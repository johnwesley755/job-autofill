import { FormAdapter, ControlHandlerResult } from '../types';
import { DetectedField } from '../../scanner/types';
import { scanRegistry } from '../../scanner/elementRegistry';
import { controlHandlerRegistry } from '../../filling/controlRegistry';

export class LeverAdapter implements FormAdapter {
  public platformId = 'lever';
  public platformName = 'Lever Application Form';
  public version = '1.0.0';

  public canHandle(url: string, document: Document): boolean {
    const isUrlMatch = url.includes('jobs.lever.co');
    const hasLeverDom =
      Boolean(document.querySelector('.application-form, form[action*="lever.co"]')) ||
      Boolean(document.querySelector('.application-page, .postings-btn-wrapper'));

    return isUrlMatch || hasLeverDom;
  }

  public scanFields(document: Document, sessionId: string): DetectedField[] {
    const fields: DetectedField[] = [];
    const appForm = document.querySelector('.application-form, form') || document;

    const questionRows = appForm.querySelectorAll('.application-question, .custom-question, [data-qa="custom-question"]');
    questionRows.forEach((row, idx) => {
      const labelEl = row.querySelector('.text, label, .application-label');
      const label = labelEl ? (labelEl.textContent || '').trim().replace(/\s+/g, ' ') : '';
      const isRequired = Boolean(row.querySelector('.required, [aria-required="true"], .is-required'));

      const input = row.querySelector('input:not([type="hidden"]), textarea, select');
      if (input instanceof HTMLElement) {
        const fieldId = input.id || input.getAttribute('name') || `lever_field_${idx}`;
        let fieldType: DetectedField['type'] = 'text';
        const tagName = input.tagName.toLowerCase();
        if (tagName === 'textarea') fieldType = 'textarea';
        else if (tagName === 'select') fieldType = 'select';
        else if (input instanceof HTMLInputElement) {
          if (input.type === 'email') fieldType = 'email';
          else if (input.type === 'tel') fieldType = 'tel';
          else if (input.type === 'radio') fieldType = 'radio-group';
          else if (input.type === 'checkbox') fieldType = 'checkbox-group';
          else if (input.type === 'file') fieldType = 'file';
        }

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
          isRequired,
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
    return { status: 'failed', reason: res.failureReason || 'Failed to fill lever control', interactionStarted: res.interactionStarted };
  }
}
