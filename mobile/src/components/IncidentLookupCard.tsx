import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { trackCitizenIncident } from '../api/client';
import { extractErrorMessageAndStatus, getLiveIncidentStatusMeta } from '../core/incidentSyncHistory';
import { COLORS } from '../theme/tokens';
import type { IssueClusterDto } from '../types/api.types';

export function IncidentLookupCard() {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<IssueClusterDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookup = async () => {
    if (loading) return;
    const trimmed = code.trim().toUpperCase();
    setResult(null);
    if (!trimmed) {
      setError('Nhập mã phản ánh (RPT_…) hoặc mã cụm sự cố (CLUST_…).');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const incident = await trackCitizenIncident(trimmed);
      if (incident) setResult(incident);
      else setError('Máy chủ chưa trả về thông tin phản ánh. Vui lòng thử lại.');
    } catch (requestError) {
      const { status } = extractErrorMessageAndStatus(requestError);
      setError(status === 404
        ? 'Không tìm thấy mã phản ánh trên máy chủ đang kết nối.'
        : status === 400
          ? 'Mã phản ánh chưa đúng. Kiểm tra lại mã rồi thử lại.'
          : 'Chưa tra cứu được trên máy chủ. Kiểm tra kết nối rồi thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const status = result ? getLiveIncidentStatusMeta(result.status) : null;
  const publicHistory = result?.handlingHistory?.filter(({ visibility, note }) =>
    visibility?.toUpperCase() !== 'INTERNAL' && Boolean(note?.trim())) ?? [];

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Tra cứu phản ánh</Text>
      <Text style={styles.detail}>Dùng mã đã nhận trên Web hoặc Mobile để xem tiến độ.</Text>
      <TextInput
        accessibilityLabel="Mã phản ánh hoặc mã cụm sự cố"
        editable={!loading}
        value={code}
        autoCapitalize="characters"
        autoCorrect={false}
        onChangeText={(value) => {
          setCode(value);
          setError('');
          setResult(null);
        }}
        onSubmitEditing={() => void lookup()}
        placeholder="RPT_… hoặc CLUST_…"
        placeholderTextColor={COLORS.textMuted}
        style={styles.input}
      />
      <Pressable accessibilityRole="button" disabled={loading} onPress={() => void lookup()} style={styles.button}>
        {loading && <ActivityIndicator color={COLORS.onPrimary} />}
        <Text style={styles.buttonText}>{loading ? 'Đang tra cứu…' : 'Tra cứu'}</Text>
      </Pressable>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {result && status && (
        <View style={styles.result} accessibilityLiveRegion="polite">
          <Text style={styles.title}>{result.title}</Text>
          <Text selectable style={styles.detail}>{result.clusterCode}</Text>
          <Text style={{ color: status.textColor, fontWeight: '700' }}>{status.label}</Text>
          {result.assignedUnit && <Text style={styles.detail}>Đơn vị phụ trách: {result.assignedUnit}</Text>}
          {result.resolutionNote && <Text style={styles.detail}>Phản hồi UBND: {result.resolutionNote}</Text>}
          {result.externalContactAgency && <Text style={styles.detail}>Đã liên hệ phối hợp: {result.externalContactAgency}</Text>}
          {publicHistory.map((entry, index) => (
            <Text key={`${entry.timestamp || 'history'}-${index}`} style={styles.detail}>• {entry.note}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 12, marginBottom: 12, gap: 8, backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.borderSubtle },
  title: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  detail: { fontSize: 13, color: COLORS.textSecondary },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 8, borderColor: COLORS.borderSubtle, color: COLORS.textPrimary, paddingHorizontal: 10 },
  button: { minHeight: 44, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, borderRadius: 8, backgroundColor: COLORS.citizenCrimson },
  buttonText: { color: COLORS.onPrimary, fontWeight: '700' },
  error: { color: COLORS.citizenCrimson },
  result: { gap: 5 },
});
