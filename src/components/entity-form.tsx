import { zodResolver } from '@hookform/resolvers/zod';
import { ProblemError } from '@konnectere/contracts';
import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Combobox,
  DatePicker,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Textarea,
} from '@konnectere/ui';
import { useState } from 'react';
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Path,
  type Resolver,
} from 'react-hook-form';
import type { z } from 'zod';
import { isConflict } from '../api/hooks';
import { useCrmT } from '../i18n/use-crm-t';
import { parseDateOnly, toDateOnly } from '../lib/format';
import { ConflictDialog } from './conflict-dialog';

export interface Option {
  value: string;
  label: string;
}

export type FieldSpec<V extends FieldValues> =
  | {
      name: Path<V>;
      label: string;
      kind: 'text' | 'email' | 'url' | 'number' | 'datetime';
      required?: boolean;
    }
  | { name: Path<V>; label: string; kind: 'textarea' }
  | {
      name: Path<V>;
      label: string;
      kind: 'select';
      options: readonly Option[];
      allowEmpty?: boolean;
      required?: boolean;
    }
  | { name: Path<V>; label: string; kind: 'combobox'; options: readonly Option[] }
  | { name: Path<V>; label: string; kind: 'date' }
  | { name: Path<V>; label: string; kind: 'tags'; options: readonly Option[] };

export interface EntityFormProps<V extends FieldValues> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  schema: z.ZodType<V, FieldValues>;
  fields: readonly FieldSpec<V>[];
  defaultValues: DefaultValues<V>;
  /** Persiste el registro. Un 409 abre el diálogo de conflicto; un 400/422 se muestra en el formulario. */
  onSubmit: (values: V) => Promise<unknown>;
  /** Recarga el registro del servidor y devuelve los valores frescos del formulario. */
  onReload?: () => Promise<DefaultValues<V> | undefined>;
  submitLabel?: string;
}

const EMPTY = '__empty__';

/** Formulario de entidad en un `Sheet`: RHF + zod, errores del servidor y manejo de conflicto optimista. */
export function EntityForm<V extends FieldValues>(props: EntityFormProps<V>) {
  // Se monta sólo abierto: cada apertura arranca con valores y estado limpios (sin efectos de sincronización).
  return props.open ? <EntityFormBody {...props} /> : null;
}

function ServerError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

function FormActions({
  onCancel,
  submitting,
  submitLabel,
}: {
  onCancel: () => void;
  submitting: boolean;
  submitLabel: string | undefined;
}) {
  const t = useCrmT();
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button type="button" variant="outline" onClick={onCancel}>
        {t('common.cancel')}
      </Button>
      <Button type="submit" loading={submitting}>
        {submitLabel ?? t('common.save')}
      </Button>
    </div>
  );
}

function EntityFormBody<V extends FieldValues>({
  onOpenChange,
  title,
  description,
  schema,
  fields,
  defaultValues,
  onSubmit,
  onReload,
  submitLabel,
}: EntityFormProps<V>) {
  const t = useCrmT();
  const form = useForm<V, unknown, V>({
    resolver: zodResolver(schema as never) as unknown as Resolver<V, unknown, V>,
    defaultValues,
  });
  const [conflict, setConflict] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await onSubmit(values);
      onOpenChange(false);
    } catch (error) {
      if (isConflict(error)) setConflict(true);
      else if (error instanceof ProblemError && error.status < 500) {
        setServerError(error.problem.detail ?? error.problem.title);
      } else setServerError(t('common.unexpectedError'));
    }
  });

  const reload = async () => {
    const fresh = await onReload?.();
    if (fresh) form.reset(fresh);
    setConflict(false);
    if (!fresh) onOpenChange(false);
  };

  return (
    <>
      <Sheet open={!conflict} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description ?? ''}</SheetDescription>
          </SheetHeader>
          <Form {...form}>
            <form onSubmit={submit} noValidate className="flex flex-col gap-4 p-4">
              <ServerError message={serverError} />
              {fields.map((spec) => (
                <FormField
                  key={spec.name}
                  control={form.control}
                  name={spec.name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{spec.label}</FormLabel>
                      <FieldControl spec={spec} field={field} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
              <FormActions
                onCancel={() => onOpenChange(false)}
                submitting={form.formState.isSubmitting}
                submitLabel={submitLabel}
              />
            </form>
          </Form>
        </SheetContent>
      </Sheet>
      <ConflictDialog open={conflict} onReload={() => void reload()} />
    </>
  );
}

type InputKind = 'text' | 'email' | 'url' | 'number' | 'datetime';

type SpecOf<V extends FieldValues, K extends FieldSpec<V>['kind']> = Extract<
  FieldSpec<V>,
  { kind: K }
>;

interface ControlProps<V extends FieldValues> {
  spec: FieldSpec<V>;
  field: FieldBinding;
}

interface FieldBinding {
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur: () => void;
  name: string;
  ref: React.Ref<never>;
}

function TextareaControl({ field, text }: { field: FieldBinding; text: string }) {
  return (
    <FormControl>
      <Textarea
        rows={4}
        value={text}
        onChange={field.onChange}
        onBlur={field.onBlur}
        name={field.name}
      />
    </FormControl>
  );
}

function SelectControl<V extends FieldValues>({
  spec,
  field,
  text,
}: {
  spec: SpecOf<V, 'select'>;
  field: FieldBinding;
  text: string;
}) {
  const t = useCrmT();
  return (
    <Select
      value={text === '' ? EMPTY : text}
      onValueChange={(v) => field.onChange(v === EMPTY ? '' : v)}
    >
      <FormControl>
        <SelectTrigger>
          <SelectValue placeholder={t('common.select')} />
        </SelectTrigger>
      </FormControl>
      <SelectContent>
        {spec.allowEmpty ? <SelectItem value={EMPTY}>{t('common.none')}</SelectItem> : null}
        {spec.options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ComboboxControl<V extends FieldValues>({
  spec,
  field,
  text,
}: {
  spec: SpecOf<V, 'combobox'>;
  field: FieldBinding;
  text: string;
}) {
  const t = useCrmT();
  return (
    <FormControl>
      <Combobox
        options={spec.options}
        {...(text ? { value: text } : {})}
        onValueChange={(v) => field.onChange(v ?? '')}
        placeholder={t('common.select')}
        searchPlaceholder={t('common.search')}
        emptyText={t('common.noResults')}
      />
    </FormControl>
  );
}

function DateControl({ field, text }: { field: FieldBinding; text: string }) {
  const t = useCrmT();
  return (
    <FormControl>
      <DatePicker
        {...(parseDateOnly(text) ? { value: parseDateOnly(text) as Date } : {})}
        onChange={(d) => field.onChange(toDateOnly(d) ?? '')}
        placeholder={t('common.pickDate')}
      />
    </FormControl>
  );
}

function TagsControl<V extends FieldValues>({
  spec,
  field,
}: {
  spec: SpecOf<V, 'tags'>;
  field: FieldBinding;
}) {
  const t = useCrmT();
  const selected = Array.isArray(field.value) ? (field.value as string[]) : [];
  return (
    <div role="group" aria-label={spec.label} className="flex flex-wrap gap-3">
      {spec.options.length === 0 ? (
        <span className="text-sm text-muted-foreground">{t('common.noTags')}</span>
      ) : null}
      {spec.options.map((o) => (
        <label key={o.value} className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={selected.includes(o.value)}
            onCheckedChange={(checked) =>
              field.onChange(
                checked ? [...selected, o.value] : selected.filter((id) => id !== o.value),
              )
            }
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}

function inputType(kind: InputKind): string {
  if (kind === 'datetime') return 'datetime-local';
  return kind === 'number' ? 'text' : kind;
}

function InputControl({
  kind,
  field,
  text,
}: {
  kind: InputKind;
  field: FieldBinding;
  text: string;
}) {
  return (
    <FormControl>
      <Input
        type={inputType(kind)}
        inputMode={kind === 'number' ? 'decimal' : undefined}
        value={text}
        onChange={field.onChange}
        onBlur={field.onBlur}
        name={field.name}
      />
    </FormControl>
  );
}

function FieldControl<V extends FieldValues>({ spec, field }: ControlProps<V>) {
  const text = typeof field.value === 'string' ? field.value : '';
  switch (spec.kind) {
    case 'textarea':
      return <TextareaControl field={field} text={text} />;
    case 'select':
      return <SelectControl spec={spec} field={field} text={text} />;
    case 'combobox':
      return <ComboboxControl spec={spec} field={field} text={text} />;
    case 'date':
      return <DateControl field={field} text={text} />;
    case 'tags':
      return <TagsControl spec={spec} field={field} />;
    default:
      return <InputControl kind={spec.kind} field={field} text={text} />;
  }
}
