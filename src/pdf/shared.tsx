import { StyleSheet, Text, View } from '@react-pdf/renderer'

export const PALETTE = {
  ink: '#1d1b18',
  muted: '#5e564c',
  border: '#38322c',
  borderLight: '#b9b1a5',
  rule: '#d8d2c8',
  panel: '#f4f1eb',
  panelStrong: '#e9e4db',
  accent: '#7c1f21',
  accentSoft: '#f6ebeb',
  white: '#ffffff',
}

const footerStyles = StyleSheet.create({
  footer: {
    position: 'absolute',
    bottom: 10,
    left: 26,
    right: 26,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 6.5,
    color: PALETTE.muted,
    borderTopWidth: 0.6,
    borderTopColor: PALETTE.borderLight,
    paddingTop: 3,
  },
})

export function PageFooter({ name, edition }: { name: string; edition: string }) {
  return (
    <View fixed style={footerStyles.footer}>
      <Text>{`${name} · Справочные материалы D&D ${edition}`}</Text>
      <Text render={({ pageNumber, totalPages }) => `Стр. ${pageNumber} из ${totalPages}`} />
    </View>
  )
}
