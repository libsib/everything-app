import Constants from 'expo-constants';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { clearTempCache, tempCacheBytes } from '@/core/media';
import type { ToolCategory, ToolManifest } from '@/core/types/tool';
import {
  cardShadow,
  categoryTone,
  Icon,
  type IconName,
  radius,
  Sidebar,
  type SidebarItem,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { TOOLS } from '@/features/registry';

type SectionId = ToolCategory | 'all';

const CATEGORIES: { id: ToolCategory; label: string; icon: IconName }[] = [
  { id: 'general', label: 'Quick', icon: 'lightning-bolt-outline' },
  { id: 'pdf', label: 'PDF', icon: 'file-document-outline' },
  { id: 'video', label: 'Video', icon: 'video-outline' },
  { id: 'image', label: 'Image', icon: 'image-outline' },
  { id: 'audio', label: 'Audio', icon: 'music-note-outline' },
];

function ToolLink({
  tool,
  fill = false,
  children,
}: {
  tool: ToolManifest;
  /** Stretch to the parent's height (grid tiles), so tiles in one row match. */
  fill?: boolean;
  children: React.ReactNode;
}) {
  if (!tool.href) return <>{children}</>;
  return (
    <Link href={tool.href} asChild>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => ({
          flex: fill ? 1 : undefined,
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        })}
      >
        {children}
      </Pressable>
    </Link>
  );
}

/** Tool card used in the All Tools Bento grid (2-column or full-width when trailing odd item). */
function BentoTile({ tool, fullWidth = false }: { tool: ToolManifest; fullWidth?: boolean }) {
  const t = useTheme();
  const tone = categoryTone(t, tool.category);
  const enabled = Boolean(tool.href);

  return (
    <View style={fullWidth ? styles.bentoFull : styles.bentoCol}>
      <ToolLink tool={tool} fill>
        <View
          style={[
            styles.bentoCard,
            fullWidth ? styles.bentoCardFull : null,
            { backgroundColor: t.card, borderColor: t.border, opacity: enabled ? 1 : 0.55 },
            cardShadow(t),
          ]}
        >
          <View style={styles.bentoTop}>
            <View style={[styles.iconBadge, { backgroundColor: tone.bg }]}>
              <Icon name={tool.icon} size={22} color={tone.fg} />
            </View>
            {enabled ? (
              <Icon name="arrow-top-right" size={16} color={t.muted} />
            ) : (
              <Text variant="caption" muted>
                Soon
              </Text>
            )}
          </View>
          <View style={styles.bentoBody}>
            <Text style={styles.tileTitle} numberOfLines={2}>
              {tool.title}
            </Text>
            <Text variant="caption" muted numberOfLines={2}>
              {tool.description}
            </Text>
          </View>
        </View>
      </ToolLink>
    </View>
  );
}

/** Horizontal list card used for single-category views and search results. */
function ToolRow({ tool }: { tool: ToolManifest }) {
  const t = useTheme();
  const tone = categoryTone(t, tool.category);
  const enabled = Boolean(tool.href);

  return (
    <ToolLink tool={tool}>
      <View
        style={[
          styles.row,
          { backgroundColor: t.card, borderColor: t.border, opacity: enabled ? 1 : 0.55 },
          cardShadow(t),
        ]}
      >
        <View style={[styles.rowIconBadge, { backgroundColor: tone.bg }]}>
          <Icon name={tool.icon} size={22} color={tone.fg} />
        </View>
        <View style={styles.rowText}>
          <Text variant="heading">{tool.title}</Text>
          <Text variant="caption" muted numberOfLines={2}>
            {tool.description}
          </Text>
        </View>
        {enabled ? (
          <View style={[styles.chevronPill, { backgroundColor: t.surface }]}>
            <Icon name="chevron-right" size={18} color={t.muted} />
          </View>
        ) : (
          <Text variant="caption" muted>
            Soon
          </Text>
        )}
      </View>
    </ToolLink>
  );
}

function matchesQuery(tool: ToolManifest, q: string): boolean {
  if (
    tool.title.toLowerCase().includes(q) ||
    tool.description.toLowerCase().includes(q) ||
    tool.category.includes(q)
  ) {
    return true;
  }
  return Boolean(tool.keywords?.some((kw) => kw.toLowerCase().includes(q)));
}

export default function Home() {
  const t = useTheme();
  const [section, setSection] = useState<SectionId>('all');
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [cacheBytes, setCacheBytes] = useState(0);

  const normalizedQuery = query.trim().toLowerCase();
  const groups = CATEGORIES.map((c) => ({
    ...c,
    tone: categoryTone(t, c.id),
    tools: TOOLS.filter((tool) => tool.category === c.id),
  })).filter((g) => g.tools.length > 0);

  const version = Constants.expoConfig?.version;
  const activeGroup = groups.find((g) => g.id === section);
  const searchedTools = normalizedQuery
    ? TOOLS.filter(
        (tool) =>
          (section === 'all' || tool.category === section) && matchesQuery(tool, normalizedQuery),
      )
    : null;

  const openMenu = () => {
    setCacheBytes(tempCacheBytes());
    setMenuOpen(true);
  };

  const drawerItems: SidebarItem[] = [
    {
      id: 'clear-cache',
      label: 'Clear temporary cache',
      description: 'Remove exported temp outputs and shared copies',
      icon: 'broom',
      badge: cacheBytes > 0 ? formatBytes(cacheBytes) : 'Empty',
      tone: categoryTone(t, 'image'),
      disabled: cacheBytes === 0,
      onPress: () => {
        const freed = clearTempCache();
        setCacheBytes(0);
        Alert.alert(
          'Cache cleared',
          freed > 0 ? `Freed ${formatBytes(freed)} of temporary files.` : 'Cache is already empty.',
        );
      },
    },
    {
      id: 'share-tip',
      label: 'Share from other apps',
      description: 'Pick Everything in the share sheet to jump to a matching tool',
      icon: 'share-variant-outline',
      tone: { fg: t.accent, bg: t.accentSoft },
      onPress: () => {
        setMenuOpen(false);
        Alert.alert(
          'Share straight into Everything',
          'In your gallery, files app, or YouTube, tap Share and pick Everything to open PDFs, videos, photos, audio, or links in a matching tool.',
        );
      },
    },
    {
      id: 'licenses',
      label: 'Open-source engines',
      description: 'Built with Expo, pdf-lib, Media3, react-native-compressor & yt-dlp',
      icon: 'code-braces',
      tone: categoryTone(t, 'video'),
    },
  ];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: t.bg }]} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header */}
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open app menu"
            hitSlop={8}
            onPress={openMenu}
            style={({ pressed }) => [
              styles.menuBtn,
              { backgroundColor: t.card, borderColor: t.border, opacity: pressed ? 0.7 : 1 },
              cardShadow(t),
            ]}
          >
            <Icon name="menu" size={22} color={t.text} />
          </Pressable>

          <Text style={[styles.brandTitle, { color: t.text }]} numberOfLines={1}>
            Everything
          </Text>

          <View
            style={[
              styles.offlinePill,
              { backgroundColor: t.card, borderColor: t.border },
              cardShadow(t),
            ]}
          >
            <Icon name="shield-check-outline" size={14} color={t.success} />
            <Text variant="caption" style={{ color: t.text, fontWeight: '600' }}>
              On-device
            </Text>
          </View>
        </View>

        {/* Search Input */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: t.card, borderColor: t.border },
            cardShadow(t),
          ]}
        >
          <Icon name="magnify" size={20} color={t.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search tools (merge, mp4, jpg, crop…)"
            placeholderTextColor={t.muted}
            returnKeyType="search"
            autoCorrect={false}
            style={[styles.searchInput, { color: t.text }]}
          />
          {query.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={8}
              onPress={() => setQuery('')}
            >
              <Icon name="close-circle" size={18} color={t.muted} />
            </Pressable>
          ) : null}
        </View>

        {/* Horizontal Category Filter Chips */}
        <ScrollView
          horizontal
          style={styles.chipsScroll}
          accessibilityRole="tablist"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: section === 'all' }}
            onPress={() => setSection('all')}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: section === 'all' ? t.accent : t.card,
                borderColor: section === 'all' ? t.accent : t.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Icon
              name="view-grid-outline"
              size={16}
              color={section === 'all' ? t.accentText : t.muted}
            />
            <Text
              variant="caption"
              style={{
                color: section === 'all' ? t.accentText : t.text,
                fontWeight: '600',
              }}
            >
              All ({TOOLS.length})
            </Text>
          </Pressable>

          {groups.map((g) => {
            const selected = section === g.id;
            return (
              <Pressable
                key={g.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setSection(g.id)}
                style={({ pressed }) => [
                  styles.chip,
                  {
                    backgroundColor: selected ? g.tone.bg : t.card,
                    borderColor: selected ? g.tone.fg : t.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Icon name={g.icon} size={16} color={selected ? g.tone.fg : t.muted} />
                <Text
                  variant="caption"
                  style={{ color: selected ? g.tone.fg : t.text, fontWeight: '600' }}
                >
                  {g.label} ({g.tools.length})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Tool List / Bento Grid */}
        {searchedTools ? (
          searchedTools.length > 0 ? (
            <View style={styles.section}>
              <Text variant="label" muted>
                MATCHES ({searchedTools.length})
              </Text>
              {searchedTools.map((tool) => (
                <ToolRow key={tool.id} tool={tool} />
              ))}
            </View>
          ) : (
            <View style={[styles.emptyCard, { backgroundColor: t.card, borderColor: t.border }]}>
              <Icon name="magnify-close" size={28} color={t.muted} />
              <Text variant="heading">No matching tools</Text>
              <Text variant="caption" muted style={{ textAlign: 'center' }}>
                Try another keyword or clear your search to view all tools.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setQuery('');
                  setSection('all');
                }}
                style={[styles.emptyReset, { backgroundColor: t.accentSoft }]}
              >
                <Text variant="caption" style={{ color: t.accent, fontWeight: '700' }}>
                  Show all tools
                </Text>
              </Pressable>
            </View>
          )
        ) : section === 'all' ? (
          groups.map((g) => {
            const pairCount = Math.floor(g.tools.length / 2) * 2;
            const paired = g.tools.slice(0, pairCount);
            const trailing = g.tools.length % 2 === 1 ? g.tools[g.tools.length - 1] : null;
            return (
              <View key={g.id} style={styles.section}>
                <View style={styles.sectionHeader}>
                  <View style={[styles.sectionDot, { backgroundColor: g.tone.fg }]} />
                  <Text variant="label" muted style={styles.sectionTitle}>
                    {g.label.toUpperCase()}
                  </Text>
                  <View style={[styles.sectionCount, { backgroundColor: t.surface }]}>
                    <Text variant="caption" muted style={{ fontWeight: '600' }}>
                      {g.tools.length}
                    </Text>
                  </View>
                </View>

                <View style={styles.bentoGrid}>
                  {paired.map((tool) => (
                    <BentoTile key={tool.id} tool={tool} />
                  ))}
                  {trailing ? <BentoTile tool={trailing} fullWidth /> : null}
                </View>
              </View>
            );
          })
        ) : activeGroup ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={[styles.sectionDot, { backgroundColor: activeGroup.tone.fg }]} />
              <Text variant="label" muted style={styles.sectionTitle}>
                {activeGroup.label.toUpperCase()} TOOLS
              </Text>
              <View style={[styles.sectionCount, { backgroundColor: t.surface }]}>
                <Text variant="caption" muted style={{ fontWeight: '600' }}>
                  {activeGroup.tools.length}
                </Text>
              </View>
            </View>
            {activeGroup.tools.map((tool) => (
              <ToolRow key={tool.id} tool={tool} />
            ))}
          </View>
        ) : null}
      </ScrollView>

      <Sidebar
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Everything"
        subtitle={version ? `v${version}` : undefined}
        sectionLabel="UTILITIES & ABOUT"
        items={drawerItems}
        noteTitle="Zero cloud uploads"
        noteBody="All conversions, edits, and downloads stay strictly local in temporary app storage until you share or save them."
        footer="MIT License · Open Source"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  menuBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: { flex: 1, fontSize: 24, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5 },
  offlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md - 2,
    minHeight: 46,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: spacing.sm },
  // Bleed past the page padding so chips scroll off the real screen edge
  // (reads as scrollable) instead of being clipped at the content margin.
  chipsScroll: { marginHorizontal: -spacing.md },
  chipsRow: { gap: spacing.sm, paddingVertical: 2, paddingHorizontal: spacing.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 8,
  },
  section: { gap: spacing.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 2 },
  sectionDot: { width: 8, height: 8, borderRadius: radius.full },
  sectionTitle: { flex: 1 },
  sectionCount: { borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 1 },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs },
  bentoCol: { width: '50%', padding: spacing.xs },
  bentoFull: { width: '100%', padding: spacing.xs },
  bentoCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md - 2,
    gap: spacing.sm + 2,
    minHeight: 140,
    // Fill the row (both tiles same height) and anchor content to the top,
    // so titles line up even when one description is shorter.
    flex: 1,
    justifyContent: 'flex-start',
  },
  bentoCardFull: { minHeight: 118 },
  bentoTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  bentoBody: { gap: 3, marginTop: spacing.sm },
  tileTitle: { fontSize: 16, lineHeight: 21, fontWeight: '700', letterSpacing: -0.2 },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 2,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md - 2,
  },
  rowIconBadge: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  chevronPill: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyReset: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
});
