import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  PanResponder,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImageManipulator from 'expo-image-manipulator';

const MIN_CROP_SIZE = 50;

export default function ImageCropModal({ visible, image, onCancel, onCropDone }) {
  const insets = useSafeAreaInsets();
  const [workingImage, setWorkingImage] = useState(null);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [crop, setCrop] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const [processing, setProcessing] = useState(false);

  const cropRef = useRef(crop);
  cropRef.current = crop;

  const dispRef = useRef({ dispW: 0, dispH: 0, scale: 1 });
  const gestureStartCropRef = useRef(null);

  // Normalize incoming image once so EXIF orientation and pixel dimensions match CropAction 1:1
  useEffect(() => {
    let active = true;
    if (!visible || !image?.uri) {
      setWorkingImage(null);
      return;
    }

    (async () => {
      try {
        const normalized = await ImageManipulator.manipulateAsync(image.uri, [], {
          compress: 0.95,
          format: ImageManipulator.SaveFormat.JPEG,
        });
        if (active) setWorkingImage(normalized);
      } catch {
        if (image.width && image.height) {
          if (active) setWorkingImage({ uri: image.uri, width: image.width, height: image.height });
        } else {
          Image.getSize(
            image.uri,
            (width, height) => {
              if (active) setWorkingImage({ uri: image.uri, width, height });
            },
            () => {
              if (active) setWorkingImage({ uri: image.uri, width: 1000, height: 1000 });
            }
          );
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [visible, image?.uri]);

  // Compute fitted display geometry inside stage
  const getDisplayRect = () => {
    if (!workingImage || !stageSize.width || !stageSize.height) {
      return null;
    }
    const padding = 16;
    const availW = Math.max(80, stageSize.width - padding * 2);
    const availH = Math.max(80, stageSize.height - padding * 2);
    const scale = Math.min(availW / workingImage.width, availH / workingImage.height);
    const dispW = workingImage.width * scale;
    const dispH = workingImage.height * scale;
    const offsetX = (stageSize.width - dispW) / 2;
    const offsetY = (stageSize.height - dispH) / 2;
    return { scale, dispW, dispH, offsetX, offsetY };
  };

  const displayRect = getDisplayRect();
  if (displayRect) {
    dispRef.current = {
      dispW: displayRect.dispW,
      dispH: displayRect.dispH,
      scale: displayRect.scale,
    };
  }

  // Initialize crop rectangle whenever image or stage dimensions change
  useEffect(() => {
    if (!displayRect) return;
    const marginX = Math.round(displayRect.dispW * 0.04);
    const marginY = Math.round(displayRect.dispH * 0.04);
    setCrop({
      x: marginX,
      y: marginY,
      w: Math.max(MIN_CROP_SIZE, displayRect.dispW - marginX * 2),
      h: Math.max(MIN_CROP_SIZE, displayRect.dispH - marginY * 2),
    });
  }, [workingImage?.uri, workingImage?.width, workingImage?.height, stageSize.width, stageSize.height]);

  const makeResponder = (mode) =>
    useRef(
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          gestureStartCropRef.current = { ...cropRef.current };
        },
        onPanResponderMove: (_, gestureState) => {
          const start = gestureStartCropRef.current;
          const { dispW, dispH } = dispRef.current;
          if (!start || !dispW || !dispH) return;

          const { dx, dy } = gestureState;
          let { x, y, w, h } = start;

          if (mode === 'move') {
            x = Math.max(0, Math.min(dispW - w, x + dx));
            y = Math.max(0, Math.min(dispH - h, y + dy));
          } else if (mode === 'tl') {
            const right = x + w;
            const bottom = y + h;
            const newX = Math.max(0, Math.min(right - MIN_CROP_SIZE, x + dx));
            const newY = Math.max(0, Math.min(bottom - MIN_CROP_SIZE, y + dy));
            x = newX;
            y = newY;
            w = right - newX;
            h = bottom - newY;
          } else if (mode === 'tr') {
            const bottom = y + h;
            const newW = Math.max(MIN_CROP_SIZE, Math.min(dispW - x, w + dx));
            const newY = Math.max(0, Math.min(bottom - MIN_CROP_SIZE, y + dy));
            y = newY;
            w = newW;
            h = bottom - newY;
          } else if (mode === 'bl') {
            const right = x + w;
            const newX = Math.max(0, Math.min(right - MIN_CROP_SIZE, x + dx));
            const newH = Math.max(MIN_CROP_SIZE, Math.min(dispH - y, h + dy));
            x = newX;
            w = right - newX;
            h = newH;
          } else if (mode === 'br') {
            w = Math.max(MIN_CROP_SIZE, Math.min(dispW - x, w + dx));
            h = Math.max(MIN_CROP_SIZE, Math.min(dispH - y, h + dy));
          }

          setCrop({ x, y, w, h });
        },
        onPanResponderRelease: () => {
          gestureStartCropRef.current = null;
        },
      })
    ).current;

  const moveResponder = makeResponder('move');
  const tlResponder = makeResponder('tl');
  const trResponder = makeResponder('tr');
  const blResponder = makeResponder('bl');
  const brResponder = makeResponder('br');

  const handleResetCrop = () => {
    if (!displayRect) return;
    setCrop({
      x: 0,
      y: 0,
      w: displayRect.dispW,
      h: displayRect.dispH,
    });
  };

  const handleRotate = async () => {
    if (!workingImage?.uri || processing) return;
    try {
      setProcessing(true);
      const rotated = await ImageManipulator.manipulateAsync(
        workingImage.uri,
        [{ rotate: 90 }],
        { compress: 0.95, format: ImageManipulator.SaveFormat.JPEG }
      );
      setWorkingImage(rotated);
    } catch (err) {
      console.error('Rotate error:', err);
      Alert.alert('Rotate Error', err?.message || 'Failed to rotate image');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmCrop = async () => {
    if (!workingImage?.uri || !displayRect || processing) return;
    try {
      setProcessing(true);
      const scale = displayRect.scale || 1;
      const originX = Math.max(0, Math.min(workingImage.width - 1, Math.round(crop.x / scale)));
      const originY = Math.max(0, Math.min(workingImage.height - 1, Math.round(crop.y / scale)));
      const width = Math.max(1, Math.min(workingImage.width - originX, Math.round(crop.w / scale)));
      const height = Math.max(1, Math.min(workingImage.height - originY, Math.round(crop.h / scale)));

      const result = await ImageManipulator.manipulateAsync(
        workingImage.uri,
        [{ crop: { originX, originY, width, height } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
      );
      onCropDone(result);
    } catch (err) {
      console.error('Crop error:', err);
      Alert.alert('Crop Error', err?.message || 'Failed to crop image');
    } finally {
      setProcessing(false);
    }
  };

  const handleUseFull = async () => {
    if (!workingImage?.uri || processing) return;
    try {
      setProcessing(true);
      const result = await ImageManipulator.manipulateAsync(
        workingImage.uri,
        [],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
      );
      onCropDone(result);
    } catch (err) {
      console.error('Process full image error:', err);
      onCropDone(workingImage);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.safeArea, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onCancel} disabled={processing} style={styles.topBtn}>
            <Ionicons name="close" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Crop POD Image</Text>
          <TouchableOpacity onPress={handleResetCrop} disabled={processing} style={styles.resetBtn}>
            <Text style={styles.resetBtnText}>Full</Text>
          </TouchableOpacity>
        </View>

        {/* Image Stage */}
        <View
          style={styles.stage}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setStageSize({ width, height });
          }}
        >
          {workingImage && displayRect ? (
            <View
              style={{
                position: 'absolute',
                left: displayRect.offsetX,
                top: displayRect.offsetY,
                width: displayRect.dispW,
                height: displayRect.dispH,
              }}
            >
              <Image
                source={{ uri: workingImage.uri }}
                style={{ width: displayRect.dispW, height: displayRect.dispH }}
                resizeMode="stretch"
              />

              {/* Darkened Outside Masks */}
              <View style={[styles.mask, { top: 0, left: 0, right: 0, height: crop.y }]} />
              <View
                style={[
                  styles.mask,
                  {
                    top: crop.y + crop.h,
                    left: 0,
                    right: 0,
                    bottom: 0,
                  },
                ]}
              />
              <View
                style={[
                  styles.mask,
                  { top: crop.y, left: 0, width: crop.x, height: crop.h },
                ]}
              />
              <View
                style={[
                  styles.mask,
                  {
                    top: crop.y,
                    left: crop.x + crop.w,
                    right: 0,
                    height: crop.h,
                  },
                ]}
              />

              {/* Draggable Crop Box */}
              <View
                {...moveResponder.panHandlers}
                style={[
                  styles.cropBox,
                  {
                    left: crop.x,
                    top: crop.y,
                    width: crop.w,
                    height: crop.h,
                  },
                ]}
              >
                {/* Rule of thirds grid */}
                <View style={[styles.gridLineH, { top: '33.3%' }]} pointerEvents="none" />
                <View style={[styles.gridLineH, { top: '66.6%' }]} pointerEvents="none" />
                <View style={[styles.gridLineV, { left: '33.3%' }]} pointerEvents="none" />
                <View style={[styles.gridLineV, { left: '66.6%' }]} pointerEvents="none" />
              </View>

              {/* Corner Drag Handles */}
              <View
                {...tlResponder.panHandlers}
                style={[styles.handleHitArea, { left: crop.x - 16, top: crop.y - 16 }]}
              >
                <View style={[styles.cornerMarker, styles.cornerTL]} />
              </View>

              <View
                {...trResponder.panHandlers}
                style={[styles.handleHitArea, { left: crop.x + crop.w - 28, top: crop.y - 16 }]}
              >
                <View style={[styles.cornerMarker, styles.cornerTR]} />
              </View>

              <View
                {...blResponder.panHandlers}
                style={[styles.handleHitArea, { left: crop.x - 16, top: crop.y + crop.h - 28 }]}
              >
                <View style={[styles.cornerMarker, styles.cornerBL]} />
              </View>

              <View
                {...brResponder.panHandlers}
                style={[styles.handleHitArea, { left: crop.x + crop.w - 28, top: crop.y + crop.h - 28 }]}
              >
                <View style={[styles.cornerMarker, styles.cornerBR]} />
              </View>
            </View>
          ) : (
            <ActivityIndicator size="large" color="#fff" />
          )}
        </View>

        <Text style={styles.hintText}>Drag corners or box to crop the signed POD</Text>

        {/* Bottom Action Bar */}
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.secondaryAction}
            onPress={handleRotate}
            disabled={processing || !workingImage}
          >
            <Ionicons name="refresh-outline" size={20} color="#fff" />
            <Text style={styles.actionLabel}>Rotate</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryAction}
            onPress={handleUseFull}
            disabled={processing || !workingImage}
          >
            <Ionicons name="expand-outline" size={20} color="#fff" />
            <Text style={styles.actionLabel}>Use Full</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.primaryAction, (processing || !workingImage) && { opacity: 0.6 }]}
            onPress={handleConfirmCrop}
            disabled={processing || !workingImage}
          >
            {processing ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Ionicons name="checkmark" size={20} color="#fff" style={{ marginRight: 6 }} />
                <Text style={styles.primaryLabel}>Crop & Use</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#020617',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  topBtn: {
    padding: 6,
  },
  topTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  resetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1e293b',
  },
  resetBtnText: {
    color: '#93c5fd',
    fontSize: 13,
    fontWeight: '700',
  },
  stage: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mask: {
    position: 'absolute',
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
  },
  cropBox: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  handleHitArea: {
    position: 'absolute',
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cornerMarker: {
    width: 22,
    height: 22,
    borderColor: '#38bdf8',
  },
  cornerTL: {
    borderTopWidth: 4,
    borderLeftWidth: 4,
    alignSelf: 'flex-start',
    marginTop: 6,
    marginLeft: 6,
  },
  cornerTR: {
    borderTopWidth: 4,
    borderRightWidth: 4,
    alignSelf: 'flex-end',
    marginTop: 6,
    marginRight: 6,
  },
  cornerBL: {
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    alignSelf: 'flex-start',
    marginBottom: 6,
    marginLeft: 6,
  },
  cornerBR: {
    borderBottomWidth: 4,
    borderRightWidth: 4,
    alignSelf: 'flex-end',
    marginBottom: 6,
    marginRight: 6,
  },
  hintText: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 8,
    backgroundColor: '#020617',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
    backgroundColor: '#020617',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
  },
  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#1e293b',
  },
  actionLabel: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  primaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 10,
    backgroundColor: '#2563eb',
  },
  primaryLabel: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
});
