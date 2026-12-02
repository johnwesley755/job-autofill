import { FormAdapter, ControlHandlerResult } from '../types';
import { DetectedField } from '../../scanner/types';
import { scanRegistry } from '../../scanner/elementRegistry';
import { controlHandlerRegistry } from '../../filling/controlRegistry';

export class AshbyAdapter implements FormAdapter {
  public platformId = 'ashby';
  public platformName = 'Ashby Application Portal';
  public version = '1.0.0';

  public canHandle(url: string, document: Document): boolean {
    const isUrlMatch = url.includes('ashbyhq.com') || url.includes('jobs.ashbyhq.com');
    const hasAshbyDom =
      Boolean(document.querySelector('[data-ashby-form], [class*="_ashby_"], [data-testid*="ashby"]')) ||
      Boolean(document.querySelector('form[action*="ashbyhq.com"]'));

    return isUrlMatch || hasAshbyDom;
  }

  public scanFields(document: Document, sessionId: string): DetectedField[] {
    const fields: DetectedField[] = [];
    const form = document.querySelector('form, [data-ashby-form]') || document;

    const fieldContainers = form.querySelectorAll('[data-testid*="field"], [class*="_formField_"], [class*="_fieldContainer_"]');
    fieldContainers.forEach((container, idx) => {
      const labelEl = container.querySelector('label, [class*="_label_"]');
      const label = labelEl ? (labelEl.textContent || '').trim() : '';

      const input = container.querySelector('input:not([type="hidden"]), textarea, select, [role="combobox"]');
      if (input instanceof HTMLElement) {
        const fieldId = input.id || input.getAttribute('name') || `ashby_field_${idx}`;
        const fieldType: DetectedField['type'] = input.getAttribute('role') === 'combobox' ? 'custom-select' : 'text';

        scanRegistry.register(fieldId, input, (input as HTMLInputElement).value || '', undefined, {
          fieldType,
          platformId: this.platformId,
        });

        fields.push({
          id: fieldId,
          scanSessionId: sessionId,
          name: input.getAttribute('name') || undefined,
          label: label.replace(/\*/g, '').trim(),
          type: fieldType,
          isRequired: Boolean(container.querySelector('[aria-required="true"], [class*="_required_"]')),
          isDisabled: (input as HTMLInputElement).disabled || false,
          isVisible: true,
          selector: `#${CSS.escape(fieldId)}`,
          platformId: this.platformId,
        });
      }
    });

    return fields;
  }

  public async fillControl(
    field: DetectedField,
    value: string | boolean | string[],
    element: HTMLElement,
    groupedElements?: HTMLElement[]
  ): Promise<ControlHandlerResult> {
    const res = await controlHandlerRegistry.execute(element, value, groupedElements, { fieldType: field.type });
    if (res.success) {
      return { status: 'handled', verified: res.verified, actualValue: res.liveValue };
    }
    return { status: 'failed', reason: res.failureReason || 'Failed to fill ashby control', interactionStarted: res.interactionStarted };
  }
}
