import React, { useState, useEffect } from 'react';
import { 
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, 
  Alert, KeyboardAvoidingView, Platform, SafeAreaView, ActivityIndicator, Modal, FlatList,
  LayoutAnimation, UIManager
} from 'react-native';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import api from '../services/api';
import { normalizeAccountType } from '../services/transportConfig';
import { Ionicons } from '@expo/vector-icons';
import { getErrorMessage } from '../utils/errorHandler';

// Custom Searchable Dropdown Component
const CustomSelect = ({ label, value, options, onSelect, placeholder, disabled }) => {
  const [modalVisible, setModalVisible] = useState(false);
  const [search, setSearch] = useState('');

  const selectedOption = options.find(o => o.id?.toString() === value?.toString());
  const filteredOptions = options.filter(o => (o.label || '').toLowerCase().includes((search || '').toLowerCase()));

  return (
    <View style={styles.inputGroup}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity 
        style={[styles.input, disabled && { backgroundColor: '#f1f5f9' }]} 
        onPress={() => !disabled && setModalVisible(true)}
      >
        <Text style={{ color: selectedOption || value ? '#0f172a' : '#94a3b8' }}>
          {selectedOption ? selectedOption.label : (value || placeholder)}
        </Text>
      </TouchableOpacity>

      <Modal visible={modalVisible} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setModalVisible(false)}>
              <Text style={{ color: '#ef4444', fontWeight: 'bold' }}>Close</Text>
            </TouchableOpacity>
            <Text style={{ fontWeight: 'bold', fontSize: 16 }}>Select {label}</Text>
            <View style={{ width: 40 }} />
          </View>
          <View style={{ padding: 15 }}>
            <TextInput 
              style={styles.searchInput} 
              placeholder="Search..." 
              value={search} 
              onChangeText={setSearch} 
            />
          </View>
          <FlatList 
            data={filteredOptions}
            keyExtractor={(item, index) => (item.id ?? index).toString()}
            renderItem={({ item }) => (
              <TouchableOpacity 
                style={styles.modalItem}
                onPress={() => {
                  onSelect(item.id);
                  setModalVisible(false);
                  setSearch('');
                }}
              >
                <Text style={styles.modalItemText}>{item.label}</Text>
              </TouchableOpacity>
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
};

// Inline Segmented Control for small option lists (2-3 items)
const SegmentedControl = ({ label, value, options, onSelect }) => {
  return (
    <View style={styles.inputGroup}>
      <Text style={styles.label}>{label}</Text>
      <View style={{ flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 10, padding: 4 }}>
        {options.map(opt => {
          const isSelected = value === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              onPress={() => onSelect(opt.id)}
              style={{
                flex: 1,
                paddingVertical: 10,
                alignItems: 'center',
                backgroundColor: isSelected ? '#ffffff' : 'transparent',
                borderRadius: 8,
                shadowColor: isSelected ? '#000' : 'transparent',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.1,
                shadowRadius: 2,
                elevation: isSelected ? 2 : 0,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: isSelected ? '700' : '500', color: isSelected ? '#0f172a' : '#64748b' }}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const formatLocalDate = (d) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const parseLocalDate = (str) => {
  if (!str) return new Date();
  const parts = String(str).split('T')[0].split('-');
  if (parts.length === 3) {
    const parsed = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    if (!isNaN(parsed.getTime())) return parsed;
  }
  const fallback = new Date(str);
  return isNaN(fallback.getTime()) ? new Date() : fallback;
};

export default function GCModifyScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [gcSearchNumber, setGcSearchNumber] = useState('');
  const [waybillId, setWaybillId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Master Data
  const [originBranches, setOriginBranches] = useState([]);
  const [destinations, setDestinations] = useState([]);
  const [consignors, setConsignors] = useState([]);
  const [consignees, setConsignees] = useState([]);
  const [articleTypes, setArticleTypes] = useState([]);
  const [rates, setRates] = useState([]);

  const getInitialFormData = () => ({
    billDate: formatLocalDate(new Date()),
    from: '',
    to: '',
    consignor: '',
    consignee: '',
    articleDesc: '',
    totalArticles: '0',
    freight: '0.00',
    dd: '0.00',
    handling: '0.00',
    stationary: '0.00',
    totalAmount: '0.00',
    invoiceNo: '',
    declared: '',
    eWayBillNo: '',
    taxPayableBy: 'consignor',
    accountType: 'topay',
    gstPercent: '0',
    gstAmount: '0.00',
    grandTotal: '0.00',
    remarks: '',
  });

  // Form State
  const [formData, setFormData] = useState(getInitialFormData);

  const [articles, setArticles] = useState([
    { id: 1, dbId: null, type: '', noOfArticles: '', rate: 0, total: 0, ddRate: 0, ddTotal: 0, handlingRate: 0, handlingTotal: 0, freight: 0, actWt: '', chargedWt: '', amount: 0 }
  ]);

  // Auth State
  const [currentUser, setCurrentUser] = useState(null);
  const isSuperAdmin = currentUser?.role?.toLowerCase() === 'superadmin';
  const isAdminOrSuperAdmin = isSuperAdmin || currentUser?.role?.toLowerCase() === 'admin';

  // Accordion State
  const [activeSection, setActiveSection] = useState('search');

  const toggleSection = (section) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setActiveSection(activeSection === section ? null : section);
  };

  const resetWaybillForm = () => {
    setWaybillId(null);
    setShowDatePicker(false);
    setFormData(getInitialFormData());
    setArticles([
      { id: Date.now(), dbId: null, type: '', noOfArticles: '', rate: 0, total: 0, ddRate: 0, ddTotal: 0, handlingRate: 0, handlingTotal: 0, freight: 0, actWt: '', chargedWt: '', amount: 0 }
    ]);
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      const userStr = await AsyncStorage.getItem('user');
      const userObj = userStr ? JSON.parse(userStr) : null;
      if (userStr) setCurrentUser(userObj);

      const response = await api.get('/waybills/init-data');
      if (response.data.success) {
        const { branches: br, destinations: dest, consignors: cons, consignees: cnse, lookups, rates: rts } = response.data.data;

        let userRole = (userObj?.role || '').toLowerCase();
        let userBranchId = userObj?.branch_id || '';

        let filteredBranches = br || [];
        let filteredConsignors = cons || [];

        if (userRole === 'superadmin') {
          setOriginBranches(filteredBranches);
          setConsignors(filteredConsignors);
        } else {
          const myBranch = filteredBranches.find(b => parseInt(b.id) === parseInt(userBranchId));
          setOriginBranches(myBranch ? [myBranch] : []);
          setFormData(prev => ({ ...prev, from: userBranchId.toString() }));
          setConsignors(filteredConsignors.filter(c => parseInt(c.branch_id) === parseInt(userBranchId)));
        }

        setConsignees(cnse || []);
        setDestinations(dest || []);
        setRates(rts || []);
        setArticleTypes(lookups || []);
      } else {
        Alert.alert('Error', 'Failed to load master data');
      }
    } catch (error) {
      console.error(error);
      Alert.alert('Error', getErrorMessage(error, 'Failed to load master data'));
    } finally {
      setLoading(false);
    }
  };

  const searchGC = async () => {
    const trimmedGc = gcSearchNumber.trim();
    if (!trimmedGc) {
      Alert.alert('Validation Error', 'Please enter a GC Number to search.');
      return;
    }

    resetWaybillForm();
    setSearching(true);
    try {
      const response = await api.get(`/waybills/search/${encodeURIComponent(trimmedGc)}`);
      if (response.data.success && response.data.data) {
        const wb = response.data.data;
        const isDelivered =
          wb.status?.toUpperCase() === 'DELIVERED' ||
          wb.deliver_status?.toUpperCase() === 'DELIVERED';
        const userIsSuperAdmin = currentUser?.role?.toLowerCase() === 'superadmin';

        if (isDelivered && !userIsSuperAdmin) {
          Alert.alert('Modification Prohibited', 'This GC has already been DELIVERED and cannot be modified.');
          setSearching(false);
          return;
        }

        // Role Validation for Modification
        if (currentUser && !userIsSuperAdmin) {
          if (parseInt(wb.origin_branch_id) !== parseInt(currentUser.branch_id)) {
            Alert.alert('Unauthorized', 'You are not authorized to modify a GC created at another branch.');
            setSearching(false);
            return;
          }
        }

        if (isDelivered && userIsSuperAdmin) {
          Alert.alert('Delivered GC', 'Warning: This GC is already DELIVERED. As Superadmin, Bill Date and details are editable.');
        }

        setWaybillId(wb.id);
        
        setFormData({
          billDate: wb.bill_date ? String(wb.bill_date).split('T')[0] : formatLocalDate(new Date()),
          from: wb.origin_branch_id?.toString() || '',
          to: wb.destination_id?.toString() || '',
          consignor: wb.consignor_id?.toString() || '',
          consignee: wb.consignee_id?.toString() || '',
          articleDesc: wb.article_desc || '',
          totalArticles: wb.total_articles?.toString() || '0',
          freight: wb.freight_amount?.toString() || '0',
          dd: wb.dd_charges?.toString() || '0',
          handling: wb.handling_charges?.toString() || '0',
          stationary: wb.stationary_charges?.toString() || '0',
          totalAmount: wb.total_amount?.toString() || '0',
          invoiceNo: wb.invoice_no || '',
          declared: wb.declared_value?.toString() || '0',
          eWayBillNo: wb.eway_bill_no || '',
          taxPayableBy: (wb.tax_payable_by || 'consignor').toLowerCase(),
          accountType: normalizeAccountType(wb.account_type),
          gstPercent: wb.gst_percent?.toString() || '0',
          gstAmount: wb.gst_amount?.toString() || '0',
          grandTotal: wb.grand_total?.toString() || '0',
          remarks: wb.remarks || '',
        });

        if (wb.articles && wb.articles.length > 0) {
          setArticles(wb.articles.map((art, index) => ({
            id: art.id ? `db_${art.id}` : `idx_${index}`,
            dbId: art.id || null,
            type: art.article_type || '',
            noOfArticles: art.no_of_articles?.toString() || '0',
            rate: parseFloat(art.rate) || 0,
            total: parseFloat(art.total) || 0,
            ddRate: parseFloat(art.dd_rate) || 0,
            ddTotal: parseFloat(art.dd_total) || 0,
            handlingRate: parseFloat(art.handling_rate) || 0,
            handlingTotal: parseFloat(art.handling_total) || 0,
            freight: parseFloat(art.freight) || 0,
            actWt: art.actual_weight?.toString() || '0',
            chargedWt: art.charged_weight?.toString() || '0',
            amount: parseFloat(art.amount) || 0
          })));
        } else {
          setArticles([]);
        }

        setActiveSection('route');
      } else {
        Alert.alert('Not Found', 'No GC found with this number.');
      }
    } catch (error) {
      console.error(error);
      Alert.alert('Error', getErrorMessage(error, 'Failed to fetch GC details.'));
    } finally {
      setSearching(false);
    }
  };

  // Calculation Engine
  useEffect(() => {
    if (!waybillId) return;

    let totals = { articles: 0, freight: 0, dd: 0, handling: 0 };

    articles.forEach(a => {
      totals.articles += (parseFloat(a.noOfArticles) || 0);
      totals.freight += (parseFloat(a.amount) || 0);
      totals.dd += (parseFloat(a.ddTotal) || 0);
      totals.handling += (parseFloat(a.handlingTotal) || 0);
    });

    const stationary = parseFloat(formData.stationary) || 0;
    const subTotal = totals.freight + totals.dd + totals.handling + stationary;
    const gstPercent = parseFloat(formData.gstPercent) || 0;
    const gstAmount = (subTotal * gstPercent) / 100;
    const grandTotal = subTotal + gstAmount;

    setFormData(prev => ({
      ...prev,
      totalArticles: totals.articles.toString(),
      freight: totals.freight.toFixed(2),
      dd: totals.dd.toFixed(2),
      handling: totals.handling.toFixed(2),
      totalAmount: subTotal.toFixed(2),
      gstAmount: gstAmount.toFixed(2),
      grandTotal: grandTotal.toFixed(2),
    }));
  }, [articles, formData.stationary, formData.gstPercent, waybillId]);

  const calculateArticle = (updated) => {
    const qty = parseFloat(updated.noOfArticles) || 0;
    const chgWt = parseFloat(updated.chargedWt) || 0;
    const freightPerKg = parseFloat(updated.freight) || 0;
    const rate = parseFloat(updated.rate) || 0;
    
    const amount = (freightPerKg > 0) ? (chgWt * freightPerKg) : (qty * rate);
    const ddTotal = qty * (parseFloat(updated.ddRate) || 0);
    const handlingTotal = qty * (parseFloat(updated.handlingRate) || 0);

    return { ...updated, amount, total: amount, ddTotal, handlingTotal };
  };

  const handleArticleChange = (id, field, value) => {
    setArticles(articles.map(a => {
      if (a.id === id) {
        let updated = { ...a, [field]: value };
        if (field === 'freight') {
          updated.rate = 0;
        }
        return calculateArticle(updated);
      }
      return a;
    }));
  };

  const addArticle = () => {
    setArticles([...articles, { 
      id: `new_${Date.now()}`, dbId: null, type: '', noOfArticles: '', rate: 0, total: 0, 
      ddRate: 0, ddTotal: 0, handlingRate: 0, handlingTotal: 0, freight: 0, 
      actWt: '', chargedWt: '', amount: 0 
    }]);
  };

  const removeArticle = (id) => {
    if (articles.length > 1) {
      setArticles(articles.filter(a => a.id !== id));
    }
  };

  const handleSubmit = async () => {
    if (!waybillId) {
      Alert.alert('Validation Error', 'Please search and load a GC first.');
      return;
    }
    if (!formData.from || !formData.to || !formData.consignor || !formData.consignee) {
      Alert.alert('Validation Error', 'Please select Destination, Consignor, and Consignee.');
      return;
    }
    const declaredValue = parseFloat(formData.declared) || 0;
    if (declaredValue > 49999 && (!formData.eWayBillNo || formData.eWayBillNo.trim() === '')) {
      Alert.alert('Validation Error', 'Declared Value exceeds ₹49,999. E-Way Bill No. is mandatory.');
      return;
    }
    if (!formData.remarks || formData.remarks.trim() === '') {
      Alert.alert('Validation Error', 'Please add remarks explaining the reason for modification.');
      return;
    }

    try {
      setSaving(true);
      const payload = {
        bill_date: formData.billDate,
        origin_branch_id: parseInt(formData.from, 10),
        destination_id: parseInt(formData.to, 10),
        consignor_id: parseInt(formData.consignor, 10),
        consignee_id: parseInt(formData.consignee, 10),
        article_desc: formData.articleDesc,
        total_articles: parseInt(formData.totalArticles, 10) || 0,
        freight_amount: parseFloat(formData.freight) || 0,
        dd_charges: parseFloat(formData.dd) || 0,
        handling_charges: parseFloat(formData.handling) || 0,
        stationary_charges: parseFloat(formData.stationary) || 0,
        total_amount: parseFloat(formData.totalAmount) || 0,
        invoice_no: formData.invoiceNo,
        declared_value: declaredValue,
        eway_bill_no: formData.eWayBillNo,
        tax_payable_by: formData.taxPayableBy,
        account_type: formData.accountType,
        gst_percent: parseFloat(formData.gstPercent) || 0,
        gst_amount: parseFloat(formData.gstAmount) || 0,
        grand_total: parseFloat(formData.grandTotal) || 0,
        remarks: formData.remarks.trim(),
        edit_reason: formData.remarks.trim(),
        admin_id: currentUser?.id,
        role: currentUser?.role,
        articles: articles.map(art => ({
          ...(art.dbId ? { id: art.dbId } : {}),
          article_type: art.type,
          no_of_articles: parseInt(art.noOfArticles, 10) || 0,
          rate: parseFloat(art.rate) || 0,
          total: parseFloat(art.total ?? art.amount) || 0,
          handling_rate: parseFloat(art.handlingRate) || 0,
          handling_total: parseFloat(art.handlingTotal) || 0,
          dd_rate: parseFloat(art.ddRate) || 0,
          dd_total: parseFloat(art.ddTotal) || 0,
          freight: parseFloat(art.freight) || 0,
          actual_weight: parseFloat(art.actWt) || 0,
          charged_weight: parseFloat(art.chargedWt) || 0,
          amount: parseFloat(art.amount) || 0
        }))
      };

      const response = await api.put(`/waybills/${waybillId}`, payload);
      if (response.data.success) {
        resetWaybillForm();
        setGcSearchNumber('');
        setActiveSection('search');
        Alert.alert('Success', 'GC Updated Successfully!');
      } else {
        Alert.alert('Error', response.data.message || 'Failed to update GC');
      }
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Server Error updating GC'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Modify GC</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          
        {/* SECTION 0: SEARCH GC */}
        <View style={styles.accordionCard}>
          <TouchableOpacity style={styles.accordionHeader} onPress={() => toggleSection('search')}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={[styles.iconBox, { backgroundColor: '#e0e7ff' }]}>
                <Ionicons name="search" size={20} color="#4f46e5" />
              </View>
              <Text style={styles.accordionTitle}>Search GC Number</Text>
            </View>
            <Ionicons name={activeSection === 'search' ? 'chevron-up' : 'chevron-down'} size={24} color="#64748b" />
          </TouchableOpacity>

          {activeSection === 'search' && (
            <View style={styles.accordionBody}>
              <View style={styles.row}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <TextInput 
                    style={[styles.input, { fontSize: 18, fontWeight: 'bold' }]} 
                    placeholder="Enter GC Number" 
                    value={gcSearchNumber} 
                    onChangeText={setGcSearchNumber} 
                  />
                </View>
                <TouchableOpacity 
                  style={{ backgroundColor: '#4f46e5', paddingHorizontal: 20, justifyContent: 'center', borderRadius: 8 }}
                  onPress={searchGC}
                  disabled={searching}
                >
                  {searching ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: 'bold' }}>Search</Text>}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        {waybillId && (
          <>
            {/* SECTION 1: ROUTE & PARTY DETAILS */}
            <View style={styles.accordionCard}>
              <TouchableOpacity style={styles.accordionHeader} onPress={() => toggleSection('route')}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={[styles.iconBox, { backgroundColor: '#e0e7ff' }]}>
                    <Ionicons name="location" size={20} color="#4f46e5" />
                  </View>
                  <Text style={styles.accordionTitle}>Route & Party Details</Text>
                </View>
                <Ionicons name={activeSection === 'route' ? 'chevron-up' : 'chevron-down'} size={24} color="#64748b" />
              </TouchableOpacity>

              {activeSection === 'route' && (
                <View style={styles.accordionBody}>
                  <View style={styles.inputGroup}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <Text style={[styles.label, { marginBottom: 0 }]}>Bill Date</Text>
                      <Text style={{ fontSize: 11, fontWeight: '600', color: isSuperAdmin ? '#16a34a' : '#94a3b8' }}>
                        {isSuperAdmin ? 'Editable (Superadmin)' : 'Superadmin Only'}
                      </Text>
                    </View>
                    <TouchableOpacity 
                      style={[
                        styles.input,
                        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
                        !isSuperAdmin && { backgroundColor: '#f1f5f9' }
                      ]} 
                      onPress={() => isSuperAdmin && setShowDatePicker(true)}
                      disabled={!isSuperAdmin}
                    >
                      <Text style={{ color: isSuperAdmin ? '#0f172a' : '#64748b', fontSize: 15 }}>{formData.billDate}</Text>
                      <Ionicons name="calendar-outline" size={20} color="#64748b" />
                    </TouchableOpacity>
                    {showDatePicker && isSuperAdmin && (
                      <DateTimePicker
                        value={parseLocalDate(formData.billDate)}
                        mode="date"
                        display="default"
                        onChange={(event, selectedDate) => {
                          setShowDatePicker(false);
                          if (event?.type === 'set' && selectedDate) {
                            setFormData(prev => ({ ...prev, billDate: formatLocalDate(selectedDate) }));
                          }
                        }}
                      />
                    )}
                  </View>
                  <CustomSelect 
                    label="From Branch" value={formData.from} 
                    options={originBranches.map(b => ({id: b.id, label: b.branch_name}))}
                    onSelect={v => setFormData({...formData, from: v})} 
                    placeholder="Select Branch" 
                    disabled={true}
                  />
                  <CustomSelect 
                    label="To Destination" value={formData.to} 
                    options={destinations.map(d => ({id: d.id, label: d.city_name || d.branch_name}))}
                    onSelect={v => setFormData({...formData, to: v, consignee: ''})} placeholder="Select Destination" 
                  />
                  <CustomSelect 
                    label="Consignor (Sender)" value={formData.consignor} 
                    options={consignors
                      .filter(c => !formData.from || parseInt(c.branch_id) === parseInt(formData.from) || parseInt(c.id) === parseInt(formData.consignor))
                      .map(c => ({id: c.id, label: `${c.name} (${c.code || 'N/A'})`}))}
                    onSelect={v => setFormData({...formData, consignor: v})} placeholder="Select Consignor" 
                  />
                  <CustomSelect 
                    label="Consignee (Receiver)" value={formData.consignee} 
                    options={consignees.filter(c => !formData.to || parseInt(c.destination_id) === parseInt(formData.to) || parseInt(c.id) === parseInt(formData.consignee)).map(c => ({id: c.id, label: c.name}))}
                    onSelect={v => setFormData({...formData, consignee: v})} placeholder="Select Consignee" 
                  />
                  <SegmentedControl 
                    label="Pay Type" value={formData.accountType} 
                    options={[{id: 'topay', label: 'To Pay'}, {id: 'paid', label: 'Paid'}, {id: 'account', label: 'Account'}]}
                    onSelect={v => setFormData({...formData, accountType: v})} 
                  />
                  <SegmentedControl 
                    label="Tax By" value={formData.taxPayableBy} 
                    options={[{id: 'consignor', label: 'Consignor'}, {id: 'consignee', label: 'Consignee'}]}
                    onSelect={v => setFormData({...formData, taxPayableBy: v})} 
                  />
                </View>
              )}
            </View>

            {/* SECTION 2: ARTICLES */}
            <View style={styles.accordionCard}>
              <TouchableOpacity style={styles.accordionHeader} onPress={() => toggleSection('articles')}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={[styles.iconBox, { backgroundColor: '#fef3c7' }]}>
                    <Ionicons name="cube" size={20} color="#d97706" />
                  </View>
                  <Text style={styles.accordionTitle}>Articles ({articles.length})</Text>
                </View>
                <Ionicons name={activeSection === 'articles' ? 'chevron-up' : 'chevron-down'} size={24} color="#64748b" />
              </TouchableOpacity>

              {activeSection === 'articles' && (
                <View style={[styles.accordionBody, { backgroundColor: '#f8fafc' }]}>
                  {articles.map((item, index) => (
                    <View key={item.id} style={styles.articleCard}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                        <Text style={{ fontWeight: 'bold', color: '#0f172a' }}>Item #{index + 1}</Text>
                        {articles.length > 1 && (
                          <TouchableOpacity onPress={() => removeArticle(item.id)}>
                            <Ionicons name="trash" size={20} color="#ef4444" />
                          </TouchableOpacity>
                        )}
                      </View>

                      <CustomSelect 
                        label="Article Type" value={item.type} 
                        options={articleTypes.map(t => ({id: t.code, label: t.code}))}
                        onSelect={v => handleArticleChange(item.id, 'type', v)} placeholder="Select Type" 
                      />
                      
                      <View style={styles.row}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                          <Text style={styles.label}>Qty</Text>
                          <TextInput style={styles.input} keyboardType="numeric" value={item.noOfArticles} onChangeText={v => handleArticleChange(item.id, 'noOfArticles', v)} />
                        </View>
                        <View style={{ flex: 1, marginRight: 10 }}>
                          <Text style={styles.label}>Act Wt</Text>
                          <TextInput style={styles.input} keyboardType="numeric" value={item.actWt} onChangeText={v => handleArticleChange(item.id, 'actWt', v)} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Chg Wt</Text>
                          <TextInput style={styles.input} keyboardType="numeric" value={item.chargedWt} onChangeText={v => handleArticleChange(item.id, 'chargedWt', v)} />
                        </View>
                      </View>

                      <View style={styles.row}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                          <Text style={styles.label}>Freight / Kg</Text>
                          <TextInput style={styles.input} keyboardType="numeric" value={item.freight.toString()} onChangeText={v => handleArticleChange(item.id, 'freight', v)} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Total Freight</Text>
                          <View style={[styles.input, { backgroundColor: '#f1f5f9', justifyContent: 'center' }]}>
                            <Text style={{ fontWeight: 'bold', color: '#16a34a' }}>₹ {item.amount.toFixed(2)}</Text>
                          </View>
                        </View>
                      </View>

                      <View style={styles.row}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                          <Text style={styles.label}>DD Rate</Text>
                          <TextInput style={styles.input} keyboardType="numeric" value={item.ddRate.toString()} onChangeText={v => handleArticleChange(item.id, 'ddRate', v)} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>DD Total</Text>
                          <View style={[styles.input, { backgroundColor: '#f1f5f9', justifyContent: 'center' }]}>
                            <Text style={{ fontWeight: 'bold' }}>₹ {item.ddTotal.toFixed(2)}</Text>
                          </View>
                        </View>
                      </View>

                      <View style={styles.row}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                          <Text style={styles.label}>Handling Rate</Text>
                          <TextInput style={styles.input} keyboardType="numeric" value={item.handlingRate.toString()} onChangeText={v => handleArticleChange(item.id, 'handlingRate', v)} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Handling Total</Text>
                          <View style={[styles.input, { backgroundColor: '#f1f5f9', justifyContent: 'center' }]}>
                            <Text style={{ fontWeight: 'bold' }}>₹ {item.handlingTotal.toFixed(2)}</Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  ))}

                  <TouchableOpacity style={styles.addBtn} onPress={addArticle}>
                    <Ionicons name="add-circle" size={20} color="#4f46e5" style={{ marginRight: 5 }} />
                    <Text style={styles.addBtnText}>Add Article</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* SECTION 3: CHARGES */}
            <View style={styles.accordionCard}>
              <TouchableOpacity style={styles.accordionHeader} onPress={() => toggleSection('charges')}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={[styles.iconBox, { backgroundColor: '#dcfce7' }]}>
                    <Ionicons name="cash" size={20} color="#16a34a" />
                  </View>
                  <Text style={styles.accordionTitle}>Charges</Text>
                </View>
                <Ionicons name={activeSection === 'charges' ? 'chevron-up' : 'chevron-down'} size={24} color="#64748b" />
              </TouchableOpacity>

              {activeSection === 'charges' && (
                <View style={styles.accordionBody}>
                  <View style={styles.row}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.label}>Handling (₹)</Text>
                      <TextInput style={[styles.input, { backgroundColor: '#f1f5f9', color: '#64748b' }]} editable={false} value={formData.handling} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Door Delivery (₹)</Text>
                      <TextInput style={[styles.input, { backgroundColor: '#f1f5f9', color: '#64748b' }]} editable={false} value={formData.dd} />
                    </View>
                  </View>
                  <View style={styles.row}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.label}>Stationary (₹)</Text>
                      <TextInput
                        style={[styles.input, !isAdminOrSuperAdmin && { backgroundColor: '#f1f5f9', color: '#64748b' }]}
                        keyboardType="numeric"
                        editable={isAdminOrSuperAdmin}
                        value={formData.stationary}
                        onChangeText={t => setFormData({...formData, stationary: t})}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>GST %</Text>
                      <TextInput style={styles.input} keyboardType="numeric" value={formData.gstPercent} onChangeText={t => setFormData({...formData, gstPercent: t})} />
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* SECTION 4: ADDITIONAL INFO */}
            <View style={styles.accordionCard}>
              <TouchableOpacity style={styles.accordionHeader} onPress={() => toggleSection('info')}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={[styles.iconBox, { backgroundColor: '#f3e8ff' }]}>
                    <Ionicons name="document-text" size={20} color="#9333ea" />
                  </View>
                  <Text style={styles.accordionTitle}>Additional Info</Text>
                </View>
                <Ionicons name={activeSection === 'info' ? 'chevron-up' : 'chevron-down'} size={24} color="#64748b" />
              </TouchableOpacity>

              {activeSection === 'info' && (
                <View style={styles.accordionBody}>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Article Description</Text>
                    <TextInput style={styles.input} placeholder="e.g. Hardware Boxes" value={formData.articleDesc} onChangeText={t => setFormData({...formData, articleDesc: t})} />
                  </View>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>E-Way Bill No</Text>
                    <TextInput style={styles.input} value={formData.eWayBillNo} onChangeText={t => setFormData({...formData, eWayBillNo: t})} />
                  </View>
                  <View style={styles.row}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.label}>Invoice No</Text>
                      <TextInput style={styles.input} value={formData.invoiceNo} onChangeText={t => setFormData({...formData, invoiceNo: t})} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Invoice Value (₹)</Text>
                      <TextInput
                        style={[styles.input, !isAdminOrSuperAdmin && { backgroundColor: '#f1f5f9', color: '#64748b' }]}
                        keyboardType="numeric"
                        editable={isAdminOrSuperAdmin}
                        value={formData.declared}
                        onChangeText={t => setFormData({...formData, declared: t})}
                      />
                    </View>
                  </View>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Remarks</Text>
                    <TextInput style={[styles.input, { height: 80, textAlignVertical: 'top' }]} multiline value={formData.remarks} onChangeText={t => setFormData({...formData, remarks: t})} />
                  </View>
                </View>
              )}
            </View>
          </>
        )}
        </ScrollView>

        {/* STICKY FOOTER */}
        {waybillId && (
          <View style={styles.footer}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={{ fontSize: 16, color: '#64748b', fontWeight: '600' }}>Grand Total</Text>
              <Text style={{ fontSize: 24, fontWeight: '900', color: '#16a34a' }}>₹ {formData.grandTotal}</Text>
            </View>
            <TouchableOpacity 
              style={[styles.saveBtn, saving && { backgroundColor: '#94a3b8' }]}
              onPress={handleSubmit}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#fff" /> : (
                <>
                  <Ionicons name="checkmark-circle" size={24} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.saveBtnText}>Update GC</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f1f5f9' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  container: { 
    padding: 20, 
    paddingBottom: 40,
    width: '100%',
    maxWidth: 800,
    alignSelf: 'center'
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 },
  
  accordionCard: { backgroundColor: '#ffffff', borderRadius: 16, marginBottom: 15, overflow: 'hidden', elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3 },
  accordionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, backgroundColor: '#ffffff' },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  accordionTitle: { fontSize: 16, fontWeight: '700', color: '#1e293b' },
  accordionBody: { padding: 18, paddingTop: 0, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  
  articleCard: { backgroundColor: '#ffffff', borderRadius: 12, padding: 15, marginBottom: 15, borderWidth: 1, borderColor: '#e2e8f0' },
  
  inputGroup: { marginBottom: 15 },
  label: { fontSize: 13, fontWeight: '600', color: '#64748b', marginBottom: 6 },
  input: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 15, paddingVertical: 12, fontSize: 15, color: '#0f172a' },
  
  addBtn: { backgroundColor: '#e0e7ff', flexDirection: 'row', padding: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#818cf8', borderStyle: 'dashed' },
  addBtnText: { color: '#4f46e5', fontWeight: 'bold', fontSize: 15 },
  
  footer: { backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#e2e8f0', padding: 20, paddingBottom: Platform.OS === 'ios' ? 30 : 20, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 10 },
  saveBtn: { backgroundColor: '#4f46e5', borderRadius: 12, paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
  
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#e2e8f0', backgroundColor: '#ffffff' },
  searchInput: { backgroundColor: '#f1f5f9', borderRadius: 10, padding: 12, fontSize: 16, marginBottom: 10 },
  modalItem: { padding: 18, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', backgroundColor: '#ffffff' },
  modalItemText: { fontSize: 16, color: '#334155' }
});
