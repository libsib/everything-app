import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { parseSharedFiles, pickPdfs, toPickedFiles, type PickedFile } from '@/core/media';
import {
  errorMessage,
  LARGE_PDF_BYTES,
  PDF_MIME,
  PdfPasswordError,
  writeUnlockedCopy,
  type PasswordRequest,
} from '@/core/pdf';
import {
  Button,
  Card,
  OutputCard,
  PasswordPrompt,
  radius,
  Screen,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import {
  fillPdfForm,
  inspectPdfForm,
  type FillFormResult,
  type FormField,
  type FormFieldValue,
  type FormFieldValues,
  type InspectedPdfForm,
} from '../lib/forms';
import { manifest } from '../manifest';

type LoadedForm = InspectedPdfForm & { file: PickedFile };

export function PdfFormsScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialFile] = useState(() => toPickedFiles(parseSharedFiles(shared))[0] ?? null);

  const [loaded, setLoaded] = useState<LoadedForm | null>(null);
  const [values, setValues] = useState<FormFieldValues>({});
  const [flatten, setFlatten] = useState(true);
  const [loading, setLoading] = useState(Boolean(initialFile));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [passwordRequest, setPasswordRequest] = useState<PasswordRequest | null>(null);
  const loadSeq = useRef(0);

  const task = useTask<FillFormResult>();
  const busy = task.state.status === 'running';
  const taskReset = task.reset;

  const settle = useCallback(
    (seq: number, file: PickedFile, outcome: { form: InspectedPdfForm } | { error: unknown }) => {
      if (loadSeq.current !== seq) return;
      setLoading(false);
      if ('form' in outcome) {
        setPasswordRequest(null);
        setLoaded({ file, ...outcome.form });
        setValues(outcome.form.initialValues);
        taskReset();
      } else if (outcome.error instanceof PdfPasswordError) {
        setPasswordRequest({ file, wrongPassword: outcome.error.wrongPassword });
      } else {
        setPasswordRequest(null);
        setLoadError(errorMessage(outcome.error));
      }
    },
    [taskReset],
  );

  const runLoad = useCallback(
    async (file: PickedFile, job: () => Promise<{ file: PickedFile; form: InspectedPdfForm }>) => {
      const seq = ++loadSeq.current;
      setLoaded(null);
      setValues({});
      setLoadError(null);
      setLoading(true);
      taskReset();
      try {
        const res = await job();
        settle(seq, res.file, { form: res.form });
      } catch (error) {
        settle(seq, file, { error });
      }
    },
    [settle, taskReset],
  );

  useEffect(() => {
    if (!initialFile) return;
    const seq = ++loadSeq.current;
    inspectPdfForm(initialFile.uri).then(
      (form) => settle(seq, initialFile, { form }),
      (error) => settle(seq, initialFile, { error }),
    );
  }, [initialFile, settle]);

  const choose = async () => {
    const [picked] = await pickPdfs({ multiple: false });
    if (!picked) return;
    await runLoad(picked, async () => ({
      file: picked,
      form: await inspectPdfForm(picked.uri),
    }));
  };

  const unlock = async (password: string) => {
    const request = passwordRequest;
    if (!request) return;
    const { file } = request;
    await runLoad(file, async () => {
      const copy = await writeUnlockedCopy(file.uri, file.name, password);
      const form = await inspectPdfForm(copy.uri);
      return {
        file: { ...file, uri: copy.uri, size: copy.size },
        form,
      };
    });
  };

  const updateValue = (name: string, next: FormFieldValue) => {
    taskReset();
    setValues((prev) => ({ ...prev, [name]: next }));
  };

  const save = () => {
    if (!loaded) return;
    void task.run(() => fillPdfForm(loaded.file, values, loaded.initialValues, { flatten }));
  };

  const resetValues = () => {
    if (!loaded) return;
    taskReset();
    setValues(loaded.initialValues);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>Fill text fields, checkboxes, dropdowns, and radio options in a PDF form.</Text>

      <Button
        label={loaded ? 'Choose another PDF' : 'Choose PDF'}
        variant={loaded ? 'secondary' : 'primary'}
        onPress={choose}
        disabled={busy || loading}
      />

      {loading && (
        <View style={styles.loading}>
          <ActivityIndicator />
          <Text muted>Reading form fields…</Text>
        </View>
      )}

      {loadError && (
        <Card>
          <Text style={{ color: t.danger }}>{loadError}</Text>
        </Card>
      )}

      {passwordRequest && !loading && (
        <PasswordPrompt
          fileName={passwordRequest.file.name}
          wrongPassword={passwordRequest.wrongPassword}
          onSubmit={(password) => void unlock(password)}
        />
      )}

      {loaded && (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {loaded.file.name}
            </Text>
            <Text muted>
              {loaded.pageCount} {loaded.pageCount === 1 ? 'page' : 'pages'} ·{' '}
              {formatBytes(loaded.file.size)} · {loaded.fields.length}{' '}
              {loaded.fields.length === 1 ? 'field' : 'fields'}
            </Text>
            {loaded.file.size > LARGE_PDF_BYTES && (
              <Text variant="caption" style={{ color: t.danger }}>
                Large file — saving may be slow on some phones.
              </Text>
            )}
          </Card>

          {loaded.fields.length === 0 ? (
            <Card>
              <Text variant="heading">No interactive form fields</Text>
              <Text muted>
                This PDF doesn&apos;t contain fillable AcroForm fields (text boxes, checkboxes,
                dropdowns, or radio buttons).
              </Text>
            </Card>
          ) : (
            <>
              <Text variant="heading">Form fields</Text>

              {loaded.fields.map((field, index) => (
                <FieldCard
                  key={`${index}:${field.name}`}
                  field={field}
                  value={values[field.name]}
                  disabled={busy}
                  onChange={(next) => updateValue(field.name, next)}
                />
              ))}

              <Card>
                <View style={styles.switchRow}>
                  <View style={styles.flex}>
                    <Text style={styles.label}>Flatten form</Text>
                    <Text variant="caption" muted>
                      {flatten
                        ? 'Locks filled values onto the pages so they can’t be edited.'
                        : 'Keeps form fields editable in PDF viewers.'}
                    </Text>
                  </View>
                  <Switch
                    value={flatten}
                    onValueChange={(next) => {
                      taskReset();
                      setFlatten(next);
                    }}
                    disabled={busy}
                    accessibilityLabel="Flatten form"
                  />
                </View>
              </Card>

              <View style={styles.actions}>
                <Button
                  label={flatten ? 'Fill & flatten PDF' : 'Save filled PDF'}
                  icon="content-save-outline"
                  onPress={save}
                  loading={busy}
                  disabled={busy}
                />
                <Button
                  label="Reset values"
                  variant="secondary"
                  onPress={resetValues}
                  disabled={busy}
                />
              </View>

              {task.state.status === 'done' && (
                <OutputCard
                  title={task.state.result.flattened ? 'Form filled & flattened' : 'Form filled'}
                  files={[task.state.result.output]}
                  mimeType={PDF_MIME}
                />
              )}

              {task.state.status === 'error' && (
                <Card>
                  <Text style={{ color: t.danger }}>{task.state.message}</Text>
                </Card>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

function FieldCard({
  field,
  value,
  disabled,
  onChange,
}: {
  field: FormField;
  value: FormFieldValue | undefined;
  disabled: boolean;
  onChange: (next: FormFieldValue) => void;
}) {
  const t = useTheme();
  const fieldDisabled = disabled || field.readOnly;

  if (field.kind === 'checkbox') {
    const checked = Boolean(value);
    return (
      <Card>
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text style={styles.label}>{field.name}</Text>
            {field.readOnly && (
              <Text variant="caption" muted>
                Read-only
              </Text>
            )}
          </View>
          <Switch
            value={checked}
            onValueChange={onChange}
            disabled={fieldDisabled}
            accessibilityLabel={field.name}
          />
        </View>
      </Card>
    );
  }

  if (field.kind === 'text') {
    const textValue = typeof value === 'string' ? value : '';
    return (
      <Card>
        <View style={styles.headerRow}>
          <Text style={[styles.label, styles.flex]}>{field.name}</Text>
          {field.readOnly && (
            <Text variant="caption" muted>
              Read-only
            </Text>
          )}
        </View>
        <TextInput
          value={textValue}
          onChangeText={onChange}
          editable={!fieldDisabled}
          multiline={field.multiline}
          maxLength={field.maxLength}
          textAlignVertical={field.multiline ? 'top' : 'center'}
          placeholder={field.readOnly ? '' : 'Enter value…'}
          placeholderTextColor={t.muted}
          accessibilityLabel={field.name}
          style={[
            styles.input,
            field.multiline ? styles.multilineInput : null,
            {
              color: t.text,
              borderColor: t.border,
              backgroundColor: t.bg,
              opacity: fieldDisabled ? 0.6 : 1,
            },
          ]}
        />
      </Card>
    );
  }

  if (field.kind === 'dropdown') {
    const selected = Array.isArray(value) ? value : [];
    const toggleOption = (option: string) => {
      if (field.multiselect) {
        const exists = selected.includes(option);
        onChange(exists ? selected.filter((o) => o !== option) : [...selected, option]);
      } else {
        onChange(selected[0] === option ? [] : [option]);
      }
    };

    return (
      <Card>
        <View style={styles.headerRow}>
          <Text style={[styles.label, styles.flex]}>{field.name}</Text>
          {(field.readOnly || field.multiselect) && (
            <Text variant="caption" muted>
              {field.readOnly ? 'Read-only' : 'Multi-select'}
            </Text>
          )}
        </View>
        <OptionChips
          options={field.options}
          isSelected={(opt) => selected.includes(opt)}
          disabled={fieldDisabled}
          onToggle={toggleOption}
        />
      </Card>
    );
  }

  const selectedRadio = typeof value === 'string' ? value : null;
  return (
    <Card>
      <View style={styles.headerRow}>
        <Text style={[styles.label, styles.flex]}>{field.name}</Text>
        {field.readOnly && (
          <Text variant="caption" muted>
            Read-only
          </Text>
        )}
      </View>
      <OptionChips
        options={field.options}
        isSelected={(opt) => selectedRadio === opt}
        disabled={fieldDisabled}
        onToggle={(opt) => onChange(selectedRadio === opt ? null : opt)}
      />
    </Card>
  );
}

function OptionChips({
  options,
  isSelected,
  disabled,
  onToggle,
}: {
  options: string[];
  isSelected: (option: string) => boolean;
  disabled: boolean;
  onToggle: (option: string) => void;
}) {
  const t = useTheme();
  if (options.length === 0) {
    return (
      <Text variant="caption" muted>
        No options defined in this field.
      </Text>
    );
  }

  return (
    <View style={styles.chips}>
      {options.map((opt, idx) => {
        const selected = isSelected(opt);
        return (
          <Pressable
            key={`${idx}:${opt}`}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onToggle(opt)}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: selected ? t.accentSoft : t.bg,
                borderColor: selected ? t.accent : t.border,
                opacity: disabled ? 0.5 : pressed ? 0.78 : 1,
              },
            ]}
          >
            <Text
              variant="caption"
              style={{
                color: selected ? t.accent : t.text,
                fontWeight: selected ? '700' : '500',
              }}
            >
              {opt}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', padding: spacing.lg, gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  label: { fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm,
    minHeight: 46,
    fontSize: 15,
  },
  multilineInput: {
    minHeight: 96,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    borderWidth: 1,
    borderRadius: radius.full,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm + 4,
  },
  actions: {
    gap: spacing.sm,
  },
});
