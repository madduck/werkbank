<script lang="ts">
  import { describeFieldError, type Field } from './schema';

  let {
    fields,
    values = $bindable({}),
    errors = {},
    disabled = false
  }: {
    fields: Field[];
    values: Record<string, unknown>;
    errors?: Record<string, string>;
    disabled?: boolean;
  } = $props();

  const control =
    'w-full rounded-md border border-border bg-surface px-3 py-2 text-fg disabled:opacity-60';
  const idFor = (name: string) => `field-${name.replace(/[^\w-]/g, '_')}`;
  const helpFor = (name: string) => `${idFor(name)}-help`;
  const errorFor = (name: string) => `${idFor(name)}-error`;
  const text = (value: unknown) => (value === undefined || value === null ? '' : String(value));
</script>

{#each fields as f (f.name)}
  {@const described = [f.description ? helpFor(f.name) : '', errors[f.name] ? errorFor(f.name) : '']
    .filter(Boolean)
    .join(' ')}
  <div class="space-y-1">
    {#if f.kind === 'checkbox'}
      <label class="flex items-center gap-2">
        <input
          id={idFor(f.name)}
          type="checkbox"
          class="h-4 w-4 accent-accent"
          checked={values[f.name] === true}
          {disabled}
          aria-describedby={described || undefined}
          onchange={(e) => (values[f.name] = (e.currentTarget as HTMLInputElement).checked)}
        />
        <span class="text-sm font-medium">{f.label}{#if f.required}<span class="text-danger" aria-hidden="true"> *</span>{/if}</span>
      </label>
    {:else}
      <label for={idFor(f.name)} class="block text-sm font-medium">
        {f.label}{#if f.required}<span class="text-danger" aria-hidden="true"> *</span>{/if}
      </label>

      {#if f.kind === 'textarea'}
        <textarea
          id={idFor(f.name)}
          class={control}
          rows="5"
          required={f.required}
          maxlength={f.maxLength}
          {disabled}
          aria-describedby={described || undefined}
          value={text(values[f.name])}
          oninput={(e) => (values[f.name] = (e.currentTarget as HTMLTextAreaElement).value)}
        ></textarea>
      {:else if f.kind === 'select'}
        <select
          id={idFor(f.name)}
          class={control}
          required={f.required}
          {disabled}
          aria-describedby={described || undefined}
          value={text(values[f.name])}
          onchange={(e) => (values[f.name] = (e.currentTarget as HTMLSelectElement).value)}
        >
          <option value="">Choose…</option>
          {#each f.options as o (o.value)}
            <option value={o.value}>{o.label}</option>
          {/each}
        </select>
      {:else}
        <input
          id={idFor(f.name)}
          class={control}
          type={f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : 'text'}
          step={f.kind === 'number' ? (f.integer ? 1 : 'any') : undefined}
          min={f.minimum}
          max={f.maximum}
          maxlength={f.kind === 'text' ? f.maxLength : undefined}
          required={f.required}
          {disabled}
          aria-describedby={described || undefined}
          value={text(values[f.name])}
          oninput={(e) => (values[f.name] = (e.currentTarget as HTMLInputElement).value)}
        />
      {/if}
    {/if}

    {#if f.description}<p id={helpFor(f.name)} class="text-sm text-muted">{f.description}</p>{/if}
    {#if errors[f.name]}
      <p id={errorFor(f.name)} class="text-sm text-danger" role="alert">{describeFieldError(errors[f.name])}</p>
    {/if}
  </div>
{/each}
