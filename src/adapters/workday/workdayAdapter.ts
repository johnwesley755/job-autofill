import { FormAdapter, ControlHandlerResult } from '../types';
import { DetectedField } from '../../scanner/types';
import { scanRegistry } from '../../scanner/elementRegistry';
import { controlHandlerRegistry } from '../../filling/controlRegistry';

export class WorkdayAdapter implements FormAdapter {
  public platformId = 'workday';
  public platformName = 'Workday Career Portal';
  public version = '1.0.0';

  public canHandle(url: string, document: Document): boolean {
    const isUrlMatch = url.includes('myworkdayjobs.com') || url.includes('workday.com');
    const hasWorkdayDom =
      Boolean(document.querySelector('[data-automation-id*="form"], [data-automation-id*="page"]')) ||
      Boolean(document.querySelector('[data-automation-id="activeTab"], [id*="workday"]'));

    return isUrlMatch || hasWorkdayDom;
  }

  public scanFields(document: Document, sessionId: string): DetectedField[] {
    const fields: DetectedField[] = [];
    const controls = document.querySelectorAll('[data-automation-id]:not([data-automation-id="form"]):not(button)');

    controls.forEach((el, idx) => {
      const autoId = el.getAttribute('data-automation-id') || '';
      // Exclude structural containers
      if (
        autoId.includes('container') ||
        autoId.includes('section') ||
        autoId.includes('page') ||
        autoId.includes('footer')
      ) {
        return;
      }

      const input = (el.matches('input, textarea, select, [role="combobox"]') ? el : el.querySelector('input, textarea, select, [role="combobox"]')) as HTMLElement | null;
      if (input) {
        const fieldId = input.id || autoId || `wd_field_${idx}`;
        const fieldType: DetectedField['type'] = input.getAttribute('role') === 'combobox' ? 'custom-select' : 'text';

        scanRegistry.register(fieldId, input, (input as HTMLInputElement).value || '', undefined, {
          fieldType,
          platformId: this.platformId,
        });

        const labelEl =
          input.getAttribute('aria-labelledby')
            ? document.getElementById(input.getAttribute('aria-labelledby')!)
            : el.closest('[data-automation-id*="formField"]')?.querySelector('label, [data-automation-id*="label"]') ||
              el.closest('div')?.querySelector('[id*="label"], [class*="label"], label');
        const label = labelEl ? (labelEl.textContent || '').trim() : autoId.replace(/([A-Z])/g, ' $1').toLowerCase();

        fields.push({
          id: fieldId,
          scanSessionId: sessionId,
          name: autoId,
          label: label.replace(/\*/g, '').trim(),
          type: fieldType,
          isRequired: Boolean(el.closest('[data-automation-id*="formField"]')?.querySelector('[data-automation-id*="required"], abbr')),
          isDisabled: (input as HTMLInputElement).disabled || false,
          isVisible: true,
          selector: `[data-automation-id="${autoId}"]`,
          platformId: this.platformId,
          automationId: autoId,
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
    return { status: 'failed', reason: res.failureReason || 'Failed to fill workday control', interactionStarted: res.interactionStarted };
  }
}
