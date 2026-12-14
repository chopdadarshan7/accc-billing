import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { isSupabaseConfigured, supabase } from './src/lib/supabase';
import type { Customer, Invoice, InvoiceItem, Product, TeamMember } from './src/types';

type Tab = 'invoice' | 'customers' | 'products' | 'team';
type Theme = 'dark' | 'light';
type PickerKind = 'customer' | 'team' | 'product' | null;

const UNITS = ['pcs', 'kg', 'g', 'liter', 'ml', 'box', 'pack', 'meter'];

const TAB_META: { id: Tab; short: string; label: string; glyph: string }[] = [
  { id: 'invoice', short: 'Invoice', label: 'Create Invoice', glyph: '🧾' },
  { id: 'customers', short: 'Customers', label: 'Customers', glyph: '👥' },
  { id: 'products', short: 'Products', label: 'Products', glyph: '📦' },
  { id: 'team', short: 'Team', label: 'Team Members', glyph: '🛡️' },
];

export default function App() {
  const [theme, setTheme] = useState<Theme>('dark');
  const [tab, setTab] = useState<Tab>('invoice');
  const [pickerOpen, setPickerOpen] = useState<PickerKind>(null);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);

  const [cName, setCName] = useState('');
  const [cGst, setCGst] = useState('');
  const [cAddress, setCAddress] = useState('');

  const [pName, setPName] = useState('');
  const [pUnit, setPUnit] = useState('pcs');
  const [pPrice, setPPrice] = useState('');
  const [pGst, setPGst] = useState('18');

  const [tName, setTName] = useState('');
  const [tRole, setTRole] = useState('Sales');

  const [customerId, setCustomerId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState('1');
  const [draftItems, setDraftItems] = useState<InvoiceItem[]>([]);

  const isDark = theme === 'dark';
  const c = useMemo(
    () => ({
      bg: isDark ? '#000000' : '#f1f5f9',
      card: isDark ? '#09090d' : '#ffffff',
      subtle: isDark ? '#14141b' : '#f8fafc',
      border: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)',
      text: isDark ? '#ffffff' : '#0f172a',
      muted: isDark ? '#a1a1aa' : '#64748b',
      inputBg: isDark ? '#030305' : '#ffffff',
      accent: '#6366f1',
    }),
    [isDark]
  );

  useEffect(() => {
    if (!supabase) return;
    void (async () => {
      const [cRes, pRes, tRes, invRes, itemRes] = await Promise.all([
        supabase.from('customers').select('*').order('created_at', { ascending: false }),
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('team_members').select('*').order('created_at', { ascending: false }),
        supabase.from('invoices').select('*').order('created_at', { ascending: false }),
        supabase.from('invoice_items').select('*'),
      ]);
      if (cRes.data) setCustomers(cRes.data as Customer[]);
      if (pRes.data) setProducts(pRes.data as Product[]);
      if (tRes.data) setTeamMembers(tRes.data as TeamMember[]);
      if (invRes.data) {
        const byInv = new Map<string, InvoiceItem[]>();
        for (const item of (itemRes.data ?? []) as (InvoiceItem & { invoice_id: string })[]) {
          const list = byInv.get(item.invoice_id) ?? [];
          list.push(item);
          byInv.set(item.invoice_id, list);
        }
        setInvoices(
          (invRes.data as Omit<Invoice, 'items'>[]).map((row) => ({
            ...row,
            items: byInv.get(row.id) ?? [],
          }))
        );
      }
    })();
  }, []);

  const customerMap = useMemo(() => new Map(customers.map((x) => [x.id, x])), [customers]);
  const productMap = useMemo(() => new Map(products.map((x) => [x.id, x])), [products]);
  const teamMap = useMemo(() => new Map(teamMembers.map((x) => [x.id, x])), [teamMembers]);

  const totalRevenue = useMemo(
    () => invoices.reduce((sum, inv) => sum + inv.grand_total, 0),
    [invoices]
  );

  const liveItems = useMemo(() => {
    const list = [...draftItems];
    if (productId) {
      const prod = productMap.get(productId);
      const q = Number(qty);
      if (prod && Number.isFinite(q) && q > 0) {
        const base = prod.price * q;
        const gst = base * (prod.gst_percent / 100);
        list.push({
          product_id: prod.id,
          product_name: prod.name,
          unit: prod.unit,
          quantity: q,
          unit_price: prod.price,
          gst_percent: prod.gst_percent,
          line_total: Number((base + gst).toFixed(2)),
        });
      }
    }
    return list;
  }, [draftItems, productId, qty, productMap]);

  const totals = useMemo(() => {
    let sub = 0;
    let gst = 0;
    for (const it of liveItems) {
      const base = it.unit_price * it.quantity;
      sub += base;
      gst += base * (it.gst_percent / 100);
    }
    return {
      subtotal: Number(sub.toFixed(2)),
      gstTotal: Number(gst.toFixed(2)),
      grandTotal: Number((sub + gst).toFixed(2)),
    };
  }, [liveItems]);

  const previewInvoice: Invoice | null = useMemo(() => {
    if (activeInvoice) return activeInvoice;
    if (!customerId && !teamId && liveItems.length === 0) return null;
    return {
      id: 'draft',
      invoice_number: 'DRAFT-PREVIEW',
      customer_id: customerId,
      team_member_id: teamId,
      subtotal: totals.subtotal,
      gst_total: totals.gstTotal,
      grand_total: totals.grandTotal,
      created_at: new Date().toISOString(),
      items: liveItems,
    };
  }, [activeInvoice, customerId, teamId, liveItems, totals]);

  const makeId = () => Math.random().toString(36).slice(2, 11);

  const loadSampleData = async () => {
    const sampleCustomers = [
      { name: 'Patel Enterprises', gst_number: '24AABCP1234F1Z5', address: '12 GIDC Estate, Ahmedabad' },
      { name: 'Shreeji Hardware & Co.', gst_number: '24AADCS5678K1Z2', address: '45 Ring Road, Surat' },
    ];
    const sampleProducts = [
      { name: 'Industrial Lubricant Oil', unit: 'liter', price: 320, gst_percent: 18 },
      { name: 'Heavy Duty Bearing', unit: 'pcs', price: 450, gst_percent: 18 },
      { name: 'Packaging Stretch Film', unit: 'box', price: 1200, gst_percent: 12 },
    ];
    const sampleTeam = [
      { name: 'Rahul Shah', role: 'Senior Sales' },
      { name: 'Priya Mehta', role: 'Account Manager' },
    ];

    if (supabase) {
      const [cRes, pRes, tRes] = await Promise.all([
        supabase.from('customers').insert(sampleCustomers).select(),
        supabase.from('products').insert(sampleProducts).select(),
        supabase.from('team_members').insert(sampleTeam).select(),
      ]);
      if (cRes.data) setCustomers((prev) => [...(cRes.data as Customer[]), ...prev]);
      if (pRes.data) setProducts((prev) => [...(pRes.data as Product[]), ...prev]);
      if (tRes.data) setTeamMembers((prev) => [...(tRes.data as TeamMember[]), ...prev]);
    } else {
      setCustomers((prev) => [...sampleCustomers.map((x) => ({ id: makeId(), ...x })), ...prev]);
      setProducts((prev) => [...sampleProducts.map((x) => ({ id: makeId(), ...x })), ...prev]);
      setTeamMembers((prev) => [...sampleTeam.map((x) => ({ id: makeId(), ...x })), ...prev]);
    }
  };

  const saveCustomer = async () => {
    if (!cName.trim()) return;
    const payload = {
      name: cName.trim(),
      gst_number: cGst.trim().toUpperCase(),
      address: cAddress.trim(),
    };
    if (supabase) {
      const { data, error } = await supabase.from('customers').insert(payload).select().single();
      if (error) return Alert.alert('Error', error.message);
      setCustomers((prev) => [data as Customer, ...prev]);
    } else {
      setCustomers((prev) => [{ id: makeId(), ...payload }, ...prev]);
    }
    setCName('');
    setCGst('');
    setCAddress('');
  };

  const saveProduct = async () => {
    const price = Number(pPrice);
    if (!pName.trim() || !Number.isFinite(price)) return;
    const payload = {
      name: pName.trim(),
      unit: pUnit,
      price,
      gst_percent: Number(pGst) || 0,
    };
    if (supabase) {
      const { data, error } = await supabase.from('products').insert(payload).select().single();
      if (error) return Alert.alert('Error', error.message);
      setProducts((prev) => [data as Product, ...prev]);
    } else {
      setProducts((prev) => [{ id: makeId(), ...payload }, ...prev]);
    }
    setPName('');
    setPPrice('');
  };

  const saveTeamMember = async () => {
    if (!tName.trim()) return;
    const payload = { name: tName.trim(), role: tRole.trim() || 'Staff' };
    if (supabase) {
      const { data, error } = await supabase.from('team_members').insert(payload).select().single();
      if (error) return Alert.alert('Error', error.message);
      setTeamMembers((prev) => [data as TeamMember, ...prev]);
    } else {
      setTeamMembers((prev) => [{ id: makeId(), ...payload }, ...prev]);
    }
    setTName('');
  };

  const addDraftItem = () => {
    const prod = productMap.get(productId);
    const q = Number(qty);
    if (!prod || !Number.isFinite(q) || q <= 0) {
      return Alert.alert('Select Product', 'Choose a product from the list and enter a valid quantity.');
    }
    const base = prod.price * q;
    const gst = base * (prod.gst_percent / 100);
    setActiveInvoice(null);
    setDraftItems((prev) => [
      ...prev,
      {
        product_id: prod.id,
        product_name: prod.name,
        unit: prod.unit,
        quantity: q,
        unit_price: prod.price,
        gst_percent: prod.gst_percent,
        line_total: Number((base + gst).toFixed(2)),
      },
    ]);
    setProductId('');
    setQty('1');
  };

  const generateBill = async () => {
    // Auto-include pending product + qty if the user tapped Generate without tapping + Add Item first
    let itemsToSave = [...draftItems];
    if (productId) {
      const prod = productMap.get(productId);
      const q = Number(qty);
      if (prod && Number.isFinite(q) && q > 0) {
        const base = prod.price * q;
        const gst = base * (prod.gst_percent / 100);
        itemsToSave.push({
          product_id: prod.id,
          product_name: prod.name,
          unit: prod.unit,
          quantity: q,
          unit_price: prod.price,
          gst_percent: prod.gst_percent,
          line_total: Number((base + gst).toFixed(2)),
        });
      }
    }

    if (!customerId) return Alert.alert('Missing Info', 'Please select a Customer.');
    if (!teamId) return Alert.alert('Missing Info', 'Please select a Team Member.');
    if (itemsToSave.length === 0) {
      return Alert.alert('Missing Info', 'Please select a Product and enter a valid quantity.');
    }

    let sub = 0;
    let gstSum = 0;
    for (const it of itemsToSave) {
      const base = it.unit_price * it.quantity;
      sub += base;
      gstSum += base * (it.gst_percent / 100);
    }
    const subtotal = Number(sub.toFixed(2));
    const gstTotal = Number(gstSum.toFixed(2));
    const grandTotal = Number((sub + gstSum).toFixed(2));

    const invoice_number = `INV-${Date.now().toString().slice(-6)}`;
    let created: Invoice;
    if (supabase) {
      const { data: inv, error } = await supabase
        .from('invoices')
        .insert({
          invoice_number,
          customer_id: customerId,
          team_member_id: teamId,
          subtotal,
          gst_total: gstTotal,
          grand_total: grandTotal,
        })
        .select()
        .single();
      if (error) return Alert.alert('Error', error.message);
      await supabase
        .from('invoice_items')
        .insert(itemsToSave.map((it) => ({ ...it, invoice_id: inv.id })));
      created = { ...(inv as Omit<Invoice, 'items'>), items: itemsToSave };
    } else {
      created = {
        id: makeId(),
        invoice_number,
        customer_id: customerId,
        team_member_id: teamId,
        subtotal,
        gst_total: gstTotal,
        grand_total: grandTotal,
        created_at: new Date().toISOString(),
        items: itemsToSave,
      };
    }
    setInvoices((prev) => [created, ...prev]);
    setActiveInvoice(created);
    setDraftItems([]);
    setProductId('');
    setQty('1');
  };

  const topSafePadding = Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 28) + 6 : 0;
  const activeTabMeta = TAB_META.find((t) => t.id === tab)!;

  const pickerOptions = useMemo(() => {
    if (pickerOpen === 'customer') {
      return customers.map((x) => ({
        id: x.id,
        title: x.name,
        sub: x.gst_number || x.address || 'Customer',
      }));
    }
    if (pickerOpen === 'team') {
      return teamMembers.map((x) => ({ id: x.id, title: x.name, sub: x.role }));
    }
    if (pickerOpen === 'product') {
      return products.map((x) => ({
        id: x.id,
        title: x.name,
        sub: `₹${x.price.toFixed(2)} / ${x.unit} · GST ${x.gst_percent}%`,
      }));
    }
    return [];
  }, [pickerOpen, customers, teamMembers, products]);

  const onSelectPicker = (id: string) => {
    if (pickerOpen === 'customer') {
      setActiveInvoice(null);
      setCustomerId(id);
    } else if (pickerOpen === 'team') {
      setActiveInvoice(null);
      setTeamId(id);
    } else if (pickerOpen === 'product') {
      setProductId(id);
    }
    setPickerOpen(null);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg, paddingTop: topSafePadding }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Fixed App Top Bar */}
      <View style={[styles.header, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text style={[styles.headerTitle, { color: c.text }]}>{activeTabMeta.short}</Text>

        <View style={styles.headerRight}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => void loadSampleData()}
            style={[styles.pillBtn, { backgroundColor: c.subtle, borderColor: c.border }]}
          >
            <Text style={[styles.pillText, { color: c.text }]}>✦ Sample</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            style={[styles.pillBtn, { backgroundColor: c.subtle, borderColor: c.border }]}
          >
            <Text style={[styles.pillText, { color: c.text }]}>
              {isDark ? '☀ Light' : '☾ Dark'}
            </Text>
          </TouchableOpacity>

          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: isSupabaseConfigured
                  ? 'rgba(16,185,129,0.16)'
                  : 'rgba(245,158,11,0.16)',
                borderColor: isSupabaseConfigured
                  ? 'rgba(16,185,129,0.4)'
                  : 'rgba(245,158,11,0.4)',
              },
            ]}
          >
            <View
              style={[
                styles.dot,
                { backgroundColor: isSupabaseConfigured ? '#10b981' : '#f59e0b' },
              ]}
            />
            <Text
              style={[
                styles.statusText,
                { color: isSupabaseConfigured ? '#10b981' : '#f59e0b' },
              ]}
            >
              {isSupabaseConfigured ? 'Supabase' : 'Local'}
            </Text>
          </View>
        </View>
      </View>

      {/* Native Bottom-Sheet Selector Modal (Strict Dropdowns Only) */}
      <Modal
        visible={pickerOpen !== null}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setPickerOpen(null)}
      >
        <View style={styles.sheetOverlay}>
          <Pressable style={styles.sheetBackdrop} onPress={() => setPickerOpen(null)} />
          <View style={[styles.sheetBox, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={[styles.sheetHandle, { backgroundColor: c.border }]} />
            <View style={[styles.sheetHeader, { borderColor: c.border }]}>
              <Text style={[styles.sheetTitle, { color: c.text }]}>
                {pickerOpen === 'customer'
                  ? 'Select Customer'
                  : pickerOpen === 'team'
                    ? 'Select Team Member'
                    : 'Select Product'}
              </Text>
              <TouchableOpacity
                onPress={() => setPickerOpen(null)}
                style={[styles.pillBtn, { backgroundColor: c.subtle, borderColor: c.border }]}
              >
                <Text style={{ color: '#6366f1', fontWeight: '700', fontSize: 12 }}>Done</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.sheetScroll}
              contentContainerStyle={styles.sheetScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {pickerOptions.length === 0 ? (
                <View style={styles.sheetEmpty}>
                  <Text style={{ color: c.muted, textAlign: 'center', marginBottom: 12 }}>
                    No saved items yet.
                  </Text>
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={() => {
                      const target: Tab =
                        pickerOpen === 'customer'
                          ? 'customers'
                          : pickerOpen === 'team'
                            ? 'team'
                            : 'products';
                      setPickerOpen(null);
                      setTab(target);
                    }}
                  >
                    <Text style={styles.primaryBtnText}>
                      + Add {pickerOpen === 'customer' ? 'Customer' : pickerOpen === 'team' ? 'Team Member' : 'Product'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                pickerOptions.map((opt) => {
                  const selected =
                    (pickerOpen === 'customer' && customerId === opt.id) ||
                    (pickerOpen === 'team' && teamId === opt.id) ||
                    (pickerOpen === 'product' && productId === opt.id);
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      activeOpacity={0.75}
                      onPress={() => onSelectPicker(opt.id)}
                      style={[
                        styles.sheetOption,
                        {
                          backgroundColor: selected
                            ? isDark
                              ? 'rgba(99,102,241,0.2)'
                              : '#eef2ff'
                            : c.subtle,
                          borderColor: selected ? '#6366f1' : c.border,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={[styles.rowTitle, { color: c.text }]} numberOfLines={1}>
                          {opt.title}
                        </Text>
                        <Text style={[styles.rowSub, { color: c.muted }]} numberOfLines={1}>
                          {opt.sub}
                        </Text>
                      </View>
                      {selected && (
                        <Text style={{ color: '#6366f1', fontSize: 16, fontWeight: '800' }}>✓</Text>
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Scrollable Page Content */}
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* 2x2 KPI Strip */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiRow}>
            <View style={[styles.kpiCard, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={styles.kpiTop}>
                <Text style={[styles.kpiLabel, { color: c.muted }]}>Total Billed</Text>
                <View style={[styles.kpiDot, { backgroundColor: '#6366f1' }]}>
                  <Text style={styles.kpiDotText}>₹</Text>
                </View>
              </View>
              <Text style={[styles.kpiValue, { color: c.text }]} numberOfLines={1}>
                ₹{totalRevenue.toFixed(0)}
              </Text>
            </View>

            <View style={[styles.kpiCard, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={styles.kpiTop}>
                <Text style={[styles.kpiLabel, { color: c.muted }]}>Invoices</Text>
                <View style={[styles.kpiDot, { backgroundColor: '#10b981' }]}>
                  <Text style={styles.kpiDotText}>#</Text>
                </View>
              </View>
              <Text style={[styles.kpiValue, { color: c.text }]}>{invoices.length}</Text>
            </View>
          </View>

          <View style={styles.kpiRow}>
            <View style={[styles.kpiCard, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={styles.kpiTop}>
                <Text style={[styles.kpiLabel, { color: c.muted }]}>Customers</Text>
                <View style={[styles.kpiDot, { backgroundColor: '#06b6d4' }]}>
                  <Text style={styles.kpiDotText}>C</Text>
                </View>
              </View>
              <Text style={[styles.kpiValue, { color: c.text }]}>{customers.length}</Text>
            </View>

            <View style={[styles.kpiCard, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={styles.kpiTop}>
                <Text style={[styles.kpiLabel, { color: c.muted }]}>Products / Team</Text>
                <View style={[styles.kpiDot, { backgroundColor: '#a855f7' }]}>
                  <Text style={styles.kpiDotText}>P</Text>
                </View>
              </View>
              <Text style={[styles.kpiValue, { color: c.text }]}>
                {products.length}{' '}
                <Text style={{ fontSize: 13, color: c.muted }}>/ {teamMembers.length}</Text>
              </Text>
            </View>
          </View>
        </View>

        {tab === 'customers' && (
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.heading, { color: c.text }]}>Add New Customer</Text>
            <TextInput
              style={[styles.input, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
              placeholder="Customer Name *"
              placeholderTextColor={c.muted}
              value={cName}
              onChangeText={setCName}
            />
            <TextInput
              style={[styles.input, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
              placeholder="GST Number"
              placeholderTextColor={c.muted}
              value={cGst}
              onChangeText={setCGst}
              autoCapitalize="characters"
            />
            <TextInput
              style={[styles.input, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
              placeholder="Address"
              placeholderTextColor={c.muted}
              value={cAddress}
              onChangeText={setCAddress}
            />
            <TouchableOpacity activeOpacity={0.8} style={styles.primaryBtn} onPress={() => void saveCustomer()}>
              <Text style={styles.primaryBtnText}>+ Save Customer</Text>
            </TouchableOpacity>

            <Text style={[styles.subHeading, { color: c.muted }]}>
              Saved Customers ({customers.length})
            </Text>
            {customers.map((item) => (
              <View key={item.id} style={[styles.listRow, { borderColor: c.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: c.text }]}>{item.name}</Text>
                  <Text style={[styles.rowSub, { color: c.muted }]}>
                    GST: {item.gst_number || 'N/A'} {item.address ? `· ${item.address}` : ''}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.deleteChip}
                  onPress={() => setCustomers((prev) => prev.filter((x) => x.id !== item.id))}
                >
                  <Text style={styles.deleteText}>Delete</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {tab === 'products' && (
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.heading, { color: c.text }]}>Add New Product</Text>
            <TextInput
              style={[styles.input, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
              placeholder="Product Name *"
              placeholderTextColor={c.muted}
              value={pName}
              onChangeText={setPName}
            />

            <Text style={[styles.fieldLabel, { color: c.muted }]}>Select Unit</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
              {UNITS.map((u) => {
                const active = pUnit === u;
                return (
                  <TouchableOpacity
                    key={u}
                    activeOpacity={0.75}
                    onPress={() => setPUnit(u)}
                    style={[
                      styles.unitChip,
                      {
                        backgroundColor: active ? '#6366f1' : c.subtle,
                        borderColor: active ? '#6366f1' : c.border,
                      },
                    ]}
                  >
                    <Text style={[styles.unitChipText, { color: active ? '#fff' : c.text }]}>
                      {u}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.row2}>
              <TextInput
                style={[styles.input, styles.halfInput, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
                placeholder="Rate (₹) *"
                placeholderTextColor={c.muted}
                keyboardType="numeric"
                value={pPrice}
                onChangeText={setPPrice}
              />
              <TextInput
                style={[styles.input, styles.halfInput, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
                placeholder="GST %"
                placeholderTextColor={c.muted}
                keyboardType="numeric"
                value={pGst}
                onChangeText={setPGst}
              />
            </View>

            <TouchableOpacity activeOpacity={0.8} style={styles.primaryBtn} onPress={() => void saveProduct()}>
              <Text style={styles.primaryBtnText}>+ Save Product</Text>
            </TouchableOpacity>

            <Text style={[styles.subHeading, { color: c.muted }]}>
              Product Catalog ({products.length})
            </Text>
            {products.map((p) => (
              <View key={p.id} style={[styles.listRow, { borderColor: c.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: c.text }]}>{p.name}</Text>
                  <Text style={[styles.rowSub, { color: c.muted }]}>
                    ₹{p.price.toFixed(2)} / {p.unit} · GST {p.gst_percent}%
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.deleteChip}
                  onPress={() => setProducts((prev) => prev.filter((x) => x.id !== p.id))}
                >
                  <Text style={styles.deleteText}>Delete</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {tab === 'team' && (
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.heading, { color: c.text }]}>Add Team Member</Text>
            <Text style={[styles.helperText, { color: c.muted }]}>
              Only added team members appear in the invoice selector (no free typing).
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
              placeholder="Member Name *"
              placeholderTextColor={c.muted}
              value={tName}
              onChangeText={setTName}
            />
            <TextInput
              style={[styles.input, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
              placeholder="Role"
              placeholderTextColor={c.muted}
              value={tRole}
              onChangeText={setTRole}
            />
            <TouchableOpacity activeOpacity={0.8} style={styles.primaryBtn} onPress={() => void saveTeamMember()}>
              <Text style={styles.primaryBtnText}>+ Add Team Member</Text>
            </TouchableOpacity>

            <Text style={[styles.subHeading, { color: c.muted }]}>
              Authorized Team ({teamMembers.length})
            </Text>
            {teamMembers.map((m) => (
              <View key={m.id} style={[styles.listRow, { borderColor: c.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: c.text }]}>{m.name}</Text>
                  <Text style={[styles.rowSub, { color: c.muted }]}>{m.role}</Text>
                </View>
                <TouchableOpacity
                  style={styles.deleteChip}
                  onPress={() => setTeamMembers((prev) => prev.filter((x) => x.id !== m.id))}
                >
                  <Text style={styles.deleteText}>Delete</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {tab === 'invoice' && (
          <View style={styles.stack}>
            <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[styles.heading, { color: c.text }]}>Build New Bill</Text>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setPickerOpen('customer')}
                style={[styles.selectorBtn, { backgroundColor: c.subtle, borderColor: c.border }]}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.selectorLabel, { color: c.muted }]}>CUSTOMER</Text>
                  <Text style={[styles.selectorValue, { color: customerId ? c.text : c.muted }]} numberOfLines={1}>
                    {customerMap.get(customerId)?.name ?? 'Tap to choose customer'}
                  </Text>
                </View>
                <Text style={{ color: c.muted, fontSize: 16 }}>▾</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setPickerOpen('team')}
                style={[styles.selectorBtn, { backgroundColor: c.subtle, borderColor: c.border }]}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.selectorLabel, { color: c.muted }]}>TEAM MEMBER</Text>
                  <Text style={[styles.selectorValue, { color: teamId ? c.text : c.muted }]} numberOfLines={1}>
                    {teamMap.get(teamId)?.name ?? 'Tap to choose team member'}
                  </Text>
                </View>
                <Text style={{ color: c.muted, fontSize: 16 }}>▾</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setPickerOpen('product')}
                style={[styles.selectorBtn, { backgroundColor: c.subtle, borderColor: c.border }]}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.selectorLabel, { color: c.muted }]}>PRODUCT</Text>
                  <Text style={[styles.selectorValue, { color: productId ? c.text : c.muted }]} numberOfLines={1}>
                    {productMap.get(productId)
                      ? `${productMap.get(productId)!.name} (₹${productMap.get(productId)!.price}/${productMap.get(productId)!.unit})`
                      : 'Tap to choose product'}
                  </Text>
                </View>
                <Text style={{ color: c.muted, fontSize: 16 }}>▾</Text>
              </TouchableOpacity>

              <View style={styles.row2}>
                <TextInput
                  style={[styles.input, styles.halfInput, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
                  placeholder="Volume / Qty"
                  placeholderTextColor={c.muted}
                  keyboardType="numeric"
                  value={qty}
                  onChangeText={setQty}
                />
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={[styles.addItemBtn, { borderColor: '#6366f1' }]}
                  onPress={addDraftItem}
                >
                  <Text style={styles.secondaryBtnText}>+ Add Item</Text>
                </TouchableOpacity>
              </View>

              <View style={[styles.summaryBox, { backgroundColor: c.subtle, borderColor: c.border }]}>
                <View style={styles.summaryRow}>
                  <Text style={{ color: c.muted, fontSize: 13 }}>Subtotal</Text>
                  <Text style={{ color: c.muted, fontSize: 13 }}>₹{totals.subtotal.toFixed(2)}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={{ color: c.muted, fontSize: 13 }}>GST Total</Text>
                  <Text style={{ color: c.muted, fontSize: 13 }}>₹{totals.gstTotal.toFixed(2)}</Text>
                </View>
                <View style={[styles.summaryTotalRow, { borderColor: c.border }]}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>Grand Total</Text>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>
                    ₹{totals.grandTotal.toFixed(2)}
                  </Text>
                </View>
              </View>

              <TouchableOpacity activeOpacity={0.85} style={styles.primaryBtn} onPress={() => void generateBill()}>
                <Text style={styles.primaryBtnText}>Generate &amp; Save Bill</Text>
              </TouchableOpacity>
            </View>

            {previewInvoice && (
              <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
                <View style={styles.invoiceBadgeRow}>
                  <Text
                    style={[
                      styles.invoiceBadge,
                      {
                        color: previewInvoice.id === 'draft' ? '#f59e0b' : '#10b981',
                        backgroundColor:
                          previewInvoice.id === 'draft'
                            ? 'rgba(245,158,11,0.16)'
                            : 'rgba(16,185,129,0.16)',
                      },
                    ]}
                  >
                    {previewInvoice.id === 'draft' ? 'LIVE DRAFT PREVIEW' : 'FINALIZED BILL'}
                  </Text>
                </View>
                <Text style={[styles.invoiceTitle, { color: c.text }]}>TAX INVOICE</Text>
                <Text style={[styles.rowSub, { color: c.muted }]}>
                  {previewInvoice.invoice_number} ·{' '}
                  {new Date(previewInvoice.created_at).toLocaleDateString()}
                </Text>

                <View style={[styles.summaryBox, { backgroundColor: c.subtle, borderColor: c.border, marginTop: 12 }]}>
                  <Text style={{ color: c.muted, fontSize: 11, fontWeight: '700' }}>BILLED TO</Text>
                  <Text style={{ color: c.text, fontWeight: '600', marginTop: 2 }}>
                    {customerMap.get(previewInvoice.customer_id)?.name ?? 'Select a customer'}
                  </Text>
                  <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>
                    Team: {teamMap.get(previewInvoice.team_member_id)?.name ?? 'Select team member'}
                  </Text>
                </View>

                {previewInvoice.items.map((it, idx) => (
                  <View key={idx} style={[styles.listRow, { borderColor: c.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: c.text }]}>{it.product_name}</Text>
                      <Text style={[styles.rowSub, { color: c.muted }]}>
                        {it.quantity} {it.unit} × ₹{it.unit_price} (GST {it.gst_percent}%)
                      </Text>
                    </View>
                    <Text style={[styles.rowTitle, { color: c.text }]}>
                      ₹{it.line_total.toFixed(2)}
                    </Text>
                  </View>
                ))}

                <View style={[styles.summaryTotalRow, { borderColor: c.border, marginTop: 10 }]}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>Grand Total</Text>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>
                    ₹{previewInvoice.grand_total.toFixed(2)}
                  </Text>
                </View>
              </View>
            )}

            {invoices.length > 0 && (
              <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
                <Text style={[styles.heading, { color: c.text }]}>
                  Generated Bills ({invoices.length})
                </Text>
                {invoices.map((inv) => (
                  <TouchableOpacity
                    key={inv.id}
                    activeOpacity={0.7}
                    onPress={() => setActiveInvoice(inv)}
                    style={[styles.listRow, { borderColor: c.border }]}
                  >
                    <Text style={[styles.rowTitle, { color: c.text }]}>
                      {inv.invoice_number} · {customerMap.get(inv.customer_id)?.name ?? 'Customer'}
                    </Text>
                    <Text style={[styles.rowTitle, { color: '#818cf8' }]}>
                      ₹{inv.grand_total.toFixed(2)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Native Bottom App Navigation Bar */}
      <View style={[styles.bottomBar, { backgroundColor: c.card, borderColor: c.border }]}>
        {TAB_META.map((item) => {
          const active = tab === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.75}
              onPress={() => setTab(item.id)}
              style={[
                styles.bottomTab,
                active && { backgroundColor: isDark ? 'rgba(99,102,241,0.18)' : '#eef2ff' },
              ]}
            >
              <Text style={styles.bottomGlyph}>{item.glyph}</Text>
              <Text
                style={[
                  styles.bottomLabel,
                  { color: active ? '#6366f1' : c.muted },
                ]}
              >
                {item.short}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuGlyph: { fontSize: 18, fontWeight: '700' },
  headerTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  pillBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  pillText: { fontSize: 12, fontWeight: '700' },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  dot: { width: 6, height: 6, borderRadius: 999 },
  statusText: { fontSize: 12, fontWeight: '700' },
  drawerOverlay: { flex: 1, flexDirection: 'row' },
  drawerPanel: {
    width: 275,
    height: '100%',
    borderRightWidth: 1,
    justifyContent: 'space-between',
  },
  drawerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadgeText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  brandTitle: { fontSize: 15, fontWeight: '800' },
  brandSub: { fontSize: 11 },
  closeGlyph: { fontSize: 18, padding: 6 },
  drawerSection: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 6,
  },
  drawerNav: { flex: 1, paddingHorizontal: 12, gap: 6 },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  drawerItemText: { fontSize: 14, fontWeight: '600' },
  countBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  countText: { fontSize: 12, fontWeight: '700' },
  drawerFooter: { padding: 16, borderTopWidth: 1 },
  sampleBtn: { borderWidth: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  sampleBtnText: { fontSize: 13, fontWeight: '700' },
  sheetOverlay: { flex: 1, justifyContent: 'flex-end' },
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
  sheetBox: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 34,
    minHeight: 260,
    maxHeight: '70%',
  },
  sheetHandle: { width: 42, height: 4, borderRadius: 999, alignSelf: 'center', marginBottom: 14 },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
  },
  sheetTitle: { fontSize: 17, fontWeight: '800' },
  sheetScroll: { maxHeight: 340 },
  sheetScrollContent: { paddingBottom: 12 },
  sheetEmpty: { paddingVertical: 18 },
  sheetOption: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  body: { padding: 14, gap: 14, paddingBottom: 24 },
  kpiGrid: { gap: 10 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 14 },
  kpiTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kpiLabel: { fontSize: 12, fontWeight: '600' },
  kpiDot: { width: 26, height: 26, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  kpiDotText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  kpiValue: { fontSize: 20, fontWeight: '800', marginTop: 8 },
  stack: { gap: 14 },
  card: { borderRadius: 18, borderWidth: 1, padding: 16 },
  heading: { fontSize: 16, fontWeight: '800', marginBottom: 12 },
  subHeading: { fontSize: 11, fontWeight: '700', marginTop: 18, marginBottom: 6, textTransform: 'uppercase' },
  fieldLabel: { fontSize: 11, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase' },
  helperText: { fontSize: 12, marginBottom: 10 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 10,
  },
  row2: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  halfInput: { flex: 1 },
  chipRow: { marginBottom: 12 },
  unitChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
  },
  unitChipText: { fontSize: 12, fontWeight: '700' },
  selectorBtn: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectorLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  selectorValue: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  addItemBtn: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 10,
  },
  primaryBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
    shadowColor: '#4f46e5',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  secondaryBtnText: { color: '#818cf8', fontSize: 13, fontWeight: '800' },
  summaryBox: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 12, gap: 6 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 8,
    marginTop: 4,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  rowTitle: { fontSize: 14, fontWeight: '700' },
  rowSub: { fontSize: 12, marginTop: 2 },
  deleteChip: {
    backgroundColor: 'rgba(239,68,68,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    marginLeft: 8,
  },
  deleteText: { color: '#ef4444', fontSize: 11, fontWeight: '700' },
  invoiceBadgeRow: { flexDirection: 'row', marginBottom: 6 },
  invoiceBadge: { fontSize: 11, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  invoiceTitle: { fontSize: 20, fontWeight: '800' },
  bottomBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 6,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 12,
  },
  bottomGlyph: { fontSize: 16 },
  bottomLabel: { fontSize: 11, fontWeight: '700', marginTop: 2 },
});
