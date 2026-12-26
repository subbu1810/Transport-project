import React, { useState, useRef } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, ScrollView, 
  TextInput, Alert, ActivityIndicator, SafeAreaView, Modal, Image, Linking, Share
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api, { API_URL } from '../services/api';
import { resolveStorageUrl } from '../services/transportConfig';
import { getErrorMessage } from '../utils/errorHandler';
import ImageCropModal from '../components/ImageCropModal';

export default function UploadPODScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isPodCameraOpen, setIsPodCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturingPhoto, setCapturingPhoto] = useState(false);
  const [cameraFacing, setCameraFacing] = useState('back');
  const [torchEnabled, setTorchEnabled] = useState(false);
  const podCameraRef = useRef(null);

  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [cropTargetImage, setCropTargetImage] = useState(null);

  const [gcNumber, setGcNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [gcData, setGcData] = useState(null);
  
  const [selectedImage, setSelectedImage] = useState(null);
  const [uploading, setUploading] = useState(false);

  // Helper to dynamically resolve full POD URL based on active transport
  const getPodUrl = (deliveryProof) => resolveStorageUrl(deliveryProof, API_URL);

  const handleDownloadPOD = async (podUrl) => {
    try {
      if (!podUrl) {
        Alert.alert('Error', 'POD URL is not available.');
        return;
      }
      await Linking.openURL(podUrl);
    } catch (err) {
      Alert.alert('Download Error', 'Could not open POD download link: ' + err.message);
    }
  };

  const handleSharePOD = async (podUrl, gc) => {
    try {
      if (!podUrl) {
        Alert.alert('Error', 'POD file is not available to share.');
        return;
      }

      const gcNum = gc?.gc_number || gcNumber;
      const status = gc?.status || 'Delivered';
      const from = gc?.origin_branch?.branch_name || 'Origin';
      const to = gc?.destination?.city_name || gc?.destination?.branch_name || 'Destination';

      const shareMessage = 
`📦 *Garuda ERP - Proof of Delivery (POD)*
━━━━━━━━━━━━━━━━━━━━━━
📄 *GC Number:* ${gcNum}
📊 *Status:* ${status}
📍 *Route:* ${from} ➔ ${to}

🔗 *Download / View POD:*
${podUrl}`;

      await Share.share({
        title: `POD - GC #${gcNum}`,
        message: shareMessage,
        url: podUrl
      });
    } catch (err) {
      console.error('Share error:', err);
    }
  };

  const handleSearch = async (searchGcNumber = gcNumber) => {
    const numToSearch = (typeof searchGcNumber === 'string' ? searchGcNumber : gcNumber).trim().toUpperCase();
    if (!numToSearch) {
      Alert.alert('Error', 'Please enter a GC Number');
      return;
    }
    
    setLoading(true);
    setGcData(null);
    setSelectedImage(null);

    try {
      const response = await api.get(`/waybills/search/${numToSearch}`);
      
      if (response.data.success) {
        setGcData(response.data.data);
      } else {
        Alert.alert('Error', response.data.message || 'GC not found');
      }
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Connection failed or GC not found.'));
    } finally {
      setLoading(false);
    }
  };

  const handleBarcodeScanned = ({ type, data }) => {
    setIsScannerOpen(false);
    if (data) {
      const scannedGc = data.trim().toUpperCase();
      setGcNumber(scannedGc);
      setTimeout(() => {
        handleSearch(scannedGc);
      }, 300);
    }
  };

  const ensureCameraAccess = async (deniedMessage) => {
    if (cameraPermission?.granted) {
      return true;
    }

    const permissionResult = await requestCameraPermission();
    if (permissionResult.granted) {
      return true;
    }

    if (permissionResult.canAskAgain === false) {
      Alert.alert(
        'Camera Permission Required',
        `${deniedMessage} Please enable Camera access in App Settings.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]
      );
    } else {
      Alert.alert('Permission Refused', deniedMessage);
    }
    return false;
  };

  const openScanner = async () => {
    const hasAccess = await ensureCameraAccess('Camera access is required to scan barcodes.');
    if (!hasAccess) return;
    setIsScannerOpen(true);
  };

  const pickImageFromGallery = async () => {
    try {
      const existingPermission = await ImagePicker.getMediaLibraryPermissionsAsync();
      let isGranted = existingPermission.granted;

      if (!isGranted) {
        const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
        isGranted = permissionResult.granted;
      }

      if (!isGranted) {
        Alert.alert('Permission Denied', 'Gallery access permission is required to select a POD image.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.95,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setCropTargetImage(result.assets[0]);
        setIsCropModalOpen(true);
      }
    } catch (err) {
      console.error('Gallery picker error:', err);
      Alert.alert('Gallery Error', err.message || 'Failed to open gallery');
    }
  };

  const captureImageFromCamera = async () => {
    try {
      const hasAccess = await ensureCameraAccess('Camera access permission is required to capture proof of delivery.');
      if (!hasAccess) return;

      // Use in-app CameraView modal instead of external IMAGE_CAPTURE intent
      // to prevent Android 15/16/17 intent & permission-handoff failures.
      setCameraReady(false);
      setCapturingPhoto(false);
      setTorchEnabled(false);
      setCameraFacing('back');
      setIsPodCameraOpen(true);
    } catch (err) {
      console.error('Camera open error:', err);
      Alert.alert('Camera Error', err.message || 'Failed to open camera');
    }
  };

  const handleTakePodPhoto = async () => {
    if (!podCameraRef.current || !cameraReady || capturingPhoto) {
      return;
    }

    try {
      setCapturingPhoto(true);
      const photo = await podCameraRef.current.takePictureAsync({
        quality: 0.8,
      });

      if (photo?.uri) {
        setTorchEnabled(false);
        setIsPodCameraOpen(false);
        setCropTargetImage({
          uri: photo.uri,
          width: photo.width,
          height: photo.height,
        });
        setIsCropModalOpen(true);
      } else {
        Alert.alert('Camera Error', 'No image was captured. Please try again.');
      }
    } catch (err) {
      console.error('Photo capture error:', err);
      Alert.alert('Camera Error', err.message || 'Failed to capture photo');
    } finally {
      setCapturingPhoto(false);
    }
  };

  const handleUpload = async () => {
    if (!selectedImage) {
      Alert.alert('Error', 'Please select or capture an image to upload.');
      return;
    }
    if (!gcData) {
      Alert.alert('Error', 'No GC data found.');
      return;
    }

    setUploading(true);

    const formData = new FormData();
    const filename = selectedImage.uri.split('/').pop() || `pod_${gcData.gc_number}.jpg`;
    const match = /\.(\w+)$/.exec(filename);
    const ext = match ? match[1].toLowerCase() : 'jpeg';
    const type = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;

    formData.append('pod_file', {
      uri: selectedImage.uri,
      name: filename,
      type: type,
    });

    try {
      const response = await api.post(`/waybills/${gcData.id}/upload-pod`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (response.data.success) {
        Alert.alert('Success', 'POD uploaded successfully!', [
          { text: 'OK', onPress: () => {
              setSelectedImage(null);
              handleSearch(); 
          }}
        ]);
      } else {
        Alert.alert('Error', response.data.message || 'Failed to upload POD');
      }
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Upload failed. Please check your internet connection.'));
      console.error(error);
    } finally {
      setUploading(false);
    }
  };

  const existingPodUrl = gcData?.delivery_proof ? getPodUrl(gcData.delivery_proof) : null;
  const isExistingPdf = gcData?.delivery_proof?.toLowerCase().endsWith('.pdf');

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Upload / Manage POD</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {/* Search Section */}
        <View style={styles.searchCard}>
          <Text style={styles.label}>Enter GC Number</Text>
          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              value={gcNumber}
              onChangeText={setGcNumber}
              placeholder="e.g. GC-12345"
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <TouchableOpacity style={styles.scanBtn} onPress={openScanner}>
              <Ionicons name="barcode-outline" size={20} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.searchBtn} onPress={() => handleSearch()} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Ionicons name="search" size={20} color="#fff" />}
            </TouchableOpacity>
          </View>
        </View>

        {gcData && (
          <View style={styles.detailsCard}>
            <View style={styles.cardHeader}>
              <Text style={styles.gcTitle}>{gcData.gc_number}</Text>
              <View style={styles.statusBadge}>
                <Text style={styles.statusText}>{gcData.status}</Text>
              </View>
            </View>

            <View style={styles.detailRow}>
              <Ionicons name="location-outline" size={16} color="#64748b" />
              <Text style={styles.detailText}>
                {gcData.origin_branch?.branch_name} ➔ {gcData.destination?.city_name}
              </Text>
            </View>

            <View style={styles.partyBox}>
              <Text style={styles.partyLabel}>Consignor</Text>
              <Text style={styles.partyName}>{gcData.consignor?.name}</Text>
              <Text style={styles.partyLabel}>Consignee</Text>
              <Text style={styles.partyName}>{gcData.consignee?.name}</Text>
            </View>

            {/* EXISTING POD PREVIEW (IF AVAILABLE) */}
            {existingPodUrl && (
              <View style={styles.existingPodSection}>
                <View style={styles.existingHeaderRow}>
                  <Ionicons name="checkmark-circle" size={18} color="#10b981" style={{ marginRight: 6 }} />
                  <Text style={styles.existingPodTitle}>Current POD on File</Text>
                </View>

                {isExistingPdf ? (
                  <View style={styles.existingPdfBox}>
                    <Ionicons name="document-text" size={32} color="#dc2626" />
                    <Text style={styles.existingPdfText}>PDF Document Attached</Text>
                  </View>
                ) : (
                  <Image source={{ uri: existingPodUrl }} style={styles.existingPodImage} resizeMode="cover" />
                )}

                <View style={styles.existingActionRow}>
                  <TouchableOpacity 
                    style={[styles.miniBtn, { backgroundColor: '#2563eb' }]}
                    onPress={() => handleDownloadPOD(existingPodUrl)}
                  >
                    <Ionicons name="download-outline" size={16} color="#fff" style={{ marginRight: 4 }} />
                    <Text style={styles.miniBtnText}>Download</Text>
                  </TouchableOpacity>

                  <TouchableOpacity 
                    style={[styles.miniBtn, { backgroundColor: '#059669' }]}
                    onPress={() => handleSharePOD(existingPodUrl, gcData)}
                  >
                    <Ionicons name="share-social-outline" size={16} color="#fff" style={{ marginRight: 4 }} />
                    <Text style={styles.miniBtnText}>Share</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* UPLOAD / RE-UPLOAD SECTION */}
            <View style={styles.uploadSection}>
              <Text style={styles.sectionTitle}>
                {existingPodUrl ? 'Upload / Replace POD' : 'Upload Proof of Delivery'}
              </Text>
              
              {selectedImage ? (
                <View style={styles.imagePreviewContainer}>
                  <Image source={{ uri: selectedImage.uri }} style={styles.imagePreview} />
                  <TouchableOpacity
                    style={styles.cropAgainBtn}
                    onPress={() => {
                      setCropTargetImage(selectedImage);
                      setIsCropModalOpen(true);
                    }}
                  >
                    <Ionicons name="crop" size={16} color="#fff" style={{ marginRight: 4 }} />
                    <Text style={styles.cropAgainText}>Crop / Rotate</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.removeImageBtn} onPress={() => setSelectedImage(null)}>
                    <Ionicons name="close-circle" size={28} color="#ef4444" />
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.actionsRow}>
                  <TouchableOpacity style={styles.actionBtn} onPress={captureImageFromCamera}>
                    <Ionicons name="camera" size={32} color="#2563eb" />
                    <Text style={styles.actionText}>Camera</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.actionBtn} onPress={pickImageFromGallery}>
                    <Ionicons name="image" size={32} color="#059669" />
                    <Text style={styles.actionText}>Gallery</Text>
                  </TouchableOpacity>
                </View>
              )}

              {selectedImage && (
                <TouchableOpacity 
                  style={[styles.submitBtn, uploading && styles.submitBtnDisabled]} 
                  onPress={handleUpload} 
                  disabled={uploading}
                >
                  {uploading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="cloud-upload-outline" size={20} color="#fff" style={{marginRight: 8}} />
                      <Text style={styles.submitBtnText}>Submit & Save POD</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Scanner Modal */}
      <Modal visible={isScannerOpen} animationType="slide" onRequestClose={() => setIsScannerOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
          <View style={{ flex: 1 }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              onBarcodeScanned={handleBarcodeScanned}
              barcodeScannerSettings={{
                barcodeTypes: ["qr", "ean13", "ean8", "code128", "code39", "upc_e", "upc_a"],
              }}
            />
            <View style={styles.scannerOverlay}>
              <View style={styles.scannerTarget} />
            </View>
            <TouchableOpacity 
              style={[styles.closeScannerBtn, { top: Math.max(24, insets.top + 12) }]}
              onPress={() => setIsScannerOpen(false)}
            >
              <Ionicons name="close" size={32} color="#fff" />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* In-App POD Camera Modal */}
      <Modal
        visible={isPodCameraOpen}
        animationType="slide"
        onRequestClose={() => {
          setTorchEnabled(false);
          setIsPodCameraOpen(false);
        }}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
          <View style={{ flex: 1, backgroundColor: '#000' }}>
            <CameraView
              ref={podCameraRef}
              style={{ flex: 1 }}
              facing={cameraFacing}
              mode="picture"
              enableTorch={torchEnabled}
              onCameraReady={() => setCameraReady(true)}
              onMountError={(event) => {
                console.error('POD camera mount error:', event);
                setIsPodCameraOpen(false);
                Alert.alert('Camera Error', event?.message || 'Unable to start camera preview.');
              }}
            />

            {/* Top Controls */}
            <View style={[styles.podCameraTopBar, { top: Math.max(16, insets.top + 8) }]}>
              <TouchableOpacity
                style={styles.podCameraIconBtn}
                onPress={() => {
                  setTorchEnabled(false);
                  setIsPodCameraOpen(false);
                }}
              >
                <Ionicons name="close" size={26} color="#fff" />
              </TouchableOpacity>

              <Text style={styles.podCameraTitle}>Capture POD Photo</Text>

              <View style={styles.podCameraRightActions}>
                <TouchableOpacity
                  style={styles.podCameraIconBtn}
                  onPress={() => setTorchEnabled((prev) => !prev)}
                >
                  <Ionicons name={torchEnabled ? 'flash' : 'flash-off'} size={22} color={torchEnabled ? '#facc15' : '#fff'} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.podCameraIconBtn}
                  onPress={() => setCameraFacing((prev) => (prev === 'back' ? 'front' : 'back'))}
                >
                  <Ionicons name="camera-reverse-outline" size={22} color="#fff" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Bottom Shutter Bar */}
            <View style={[styles.podCameraBottomBar, { bottom: Math.max(24, insets.bottom + 16) }]}>
              <Text style={styles.podCameraHint}>
                {cameraReady ? 'Tap the button below to capture signed POD' : 'Starting camera...'}
              </Text>
              <TouchableOpacity
                style={[styles.shutterOuter, (!cameraReady || capturingPhoto) && { opacity: 0.5 }]}
                onPress={handleTakePodPhoto}
                disabled={!cameraReady || capturingPhoto}
              >
                {capturingPhoto ? (
                  <ActivityIndicator color="#2563eb" size="small" />
                ) : (
                  <View style={styles.shutterInner} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </Modal>

      {/* In-App POD Crop & Rotate Modal */}
      <ImageCropModal
        visible={isCropModalOpen}
        image={cropTargetImage}
        onCancel={() => {
          setIsCropModalOpen(false);
          setCropTargetImage(null);
        }}
        onCropDone={(croppedAsset) => {
          setSelectedImage(croppedAsset);
          setIsCropModalOpen(false);
          setCropTargetImage(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  container: { 
    padding: 16, 
    paddingBottom: 40,
    width: '100%',
    maxWidth: 800,
    alignSelf: 'center'
  },
  searchCard: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  label: { fontSize: 12, fontWeight: '700', color: '#64748b', marginBottom: 8, textTransform: 'uppercase' },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchInput: {
    flex: 1, height: 44, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8,
    paddingHorizontal: 12, fontSize: 15, backgroundColor: '#f8fafc'
  },
  scanBtn: {
    width: 44, height: 44, backgroundColor: '#475569', borderRadius: 8,
    alignItems: 'center', justifyContent: 'center'
  },
  searchBtn: {
    width: 44, height: 44, backgroundColor: '#2563eb', borderRadius: 8,
    alignItems: 'center', justifyContent: 'center'
  },
  detailsCard: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  gcTitle: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  statusBadge: { backgroundColor: '#e2e8f0', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  statusText: { fontSize: 10, fontWeight: '700', color: '#475569' },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 8 },
  detailText: { fontSize: 14, color: '#475569', fontWeight: '500' },
  partyBox: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  partyLabel: { fontSize: 10, color: '#94a3b8', fontWeight: '700', textTransform: 'uppercase', marginTop: 8 },
  partyName: { fontSize: 14, color: '#1e293b', fontWeight: '600' },
  
  // Existing POD Box
  existingPodSection: {
    marginTop: 18,
    padding: 14,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
  },
  existingHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  existingPodTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803d',
    textTransform: 'uppercase',
  },
  existingPodImage: {
    width: '100%',
    height: 180,
    borderRadius: 10,
    backgroundColor: '#e2e8f0',
    marginBottom: 10,
  },
  existingPdfBox: {
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    marginBottom: 10,
  },
  existingPdfText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#dc2626',
    marginTop: 6,
  },
  existingActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  miniBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
    borderRadius: 8,
  },
  miniBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },

  uploadSection: {
    marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#e2e8f0'
  },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a', marginBottom: 14, textTransform: 'uppercase' },
  actionsRow: {
    flexDirection: 'row', justifyContent: 'space-around', marginVertical: 10
  },
  actionBtn: {
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#f1f5f9', padding: 16, borderRadius: 12, width: '45%',
    borderWidth: 1, borderColor: '#e2e8f0', borderStyle: 'dashed'
  },
  actionText: {
    marginTop: 8, fontSize: 14, fontWeight: '600', color: '#475569'
  },
  imagePreviewContainer: {
    alignItems: 'center', marginVertical: 12, position: 'relative'
  },
  imagePreview: {
    width: '100%', height: 250, borderRadius: 12, resizeMode: 'cover'
  },
  removeImageBtn: {
    position: 'absolute', top: -10, right: -10, backgroundColor: '#fff', borderRadius: 14
  },
  cropAgainBtn: {
    position: 'absolute', bottom: 10, right: 10,
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
  },
  cropAgainText: {
    color: '#fff', fontSize: 12, fontWeight: '700',
  },
  submitBtn: {
    backgroundColor: '#16a34a', borderRadius: 8, height: 48,
    alignItems: 'center', justifyContent: 'center', marginTop: 16,
    flexDirection: 'row'
  },
  submitBtnDisabled: { backgroundColor: '#94a3b8' },
  submitBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },

  scannerOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.4)'
  },
  scannerTarget: {
    width: 250, height: 150, borderWidth: 2, borderColor: '#10b981', backgroundColor: 'transparent'
  },
  closeScannerBtn: {
    position: 'absolute', top: 40, right: 20, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 24, padding: 8
  },
  podCameraTopBar: {
    position: 'absolute', top: 20, left: 16, right: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  podCameraTitle: {
    color: '#fff', fontSize: 16, fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16,
  },
  podCameraRightActions: {
    flexDirection: 'row', gap: 10,
  },
  podCameraIconBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center',
  },
  podCameraBottomBar: {
    position: 'absolute', bottom: 28, left: 0, right: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  podCameraHint: {
    color: '#e2e8f0', fontSize: 13, fontWeight: '600', marginBottom: 16,
    backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14,
  },
  shutterOuter: {
    width: 76, height: 76, borderRadius: 38,
    borderWidth: 4, borderColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  shutterInner: {
    width: 58, height: 58, borderRadius: 29, backgroundColor: '#fff',
  }
});
