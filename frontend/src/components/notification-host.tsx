import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { subscribeToNotices, type Notice } from '@/services/notify';

export function NotificationHost() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const current = notices[0];

  useEffect(() => subscribeToNotices((notice) => {
    setNotices((items) => [...items, notice]);
  }), []);

  const dismiss = () => setNotices((items) => items.slice(1));

  return (
    <Modal visible={Boolean(current)} transparent animationType="fade" onRequestClose={dismiss}>
      <View style={s.backdrop}>
        <View style={s.dialog}>
          <Text style={s.title}>{current?.title}</Text>
          {current?.message ? <Text style={s.message}>{current.message}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Close notification" onPress={dismiss} style={({ pressed }) => [s.button, pressed && s.buttonPressed]}>
            <Text style={s.buttonText}>OK</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(76, 15, 43, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  dialog: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    backgroundColor: '#fccbdf',
    padding: 24,
    alignItems: 'center',
  },
  title: {
    color: '#dc2d72',
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 22,
    textAlign: 'center',
  },
  message: {
    color: '#85344e',
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    textAlign: 'center',
    marginTop: 12,
  },
  button: {
    minWidth: 136,
    borderRadius: 14,
    backgroundColor: '#f7659c',
    paddingHorizontal: 24,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonPressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  buttonText: { color: '#fff', fontFamily: 'Nunito_800ExtraBold' },
});
