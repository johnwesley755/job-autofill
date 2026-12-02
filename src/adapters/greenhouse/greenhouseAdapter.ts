import { FormAdapter, ControlHandlerResult } from '../types';
import { DetectedField } from '../../scanner/types';
import { scanRegistry } from '../../scanner/elementRegistry';
import { controlHandlerRegistry } from '../../filling/controlRegistry';

export class GreenhouseAdapter implements FormAdapter {
  public platformId = 'greenhouse';
  public platformName = 'Greenhouse Job Board';
  public version = '1.0.0';

  public canHandle(url: string, document: Document): boolean {
    const isUrlMatch =
      url.includes('boards.greenhouse.io') ||
      url.includes('job-boards.greenhouse.io') ||
      url.includes('grnh.se');

    const hasGreenhouseDom =
      Boolean(document.getElementById('application')) ||
      Boolean(document.getElementById('apply_form')) ||
      Boolean(document.querySelector('form[action*="greenhouse.io"]')) ||
      Boolean(document.querySelector('.sjb-page, #sjb_app, [data-mapped="greenhouse"]'));

    return isUrlMatch || hasGreenhouseDom;
  }

  public scanFields(document: Document, sessionId: string): DetectedField[] {
    const fields: DetectedField[] = [];
    const formContainer = document.getElementById('application') || document.getElementById('apply_form') || document;

    // Greenhouse field containers: .field, .custom-question, div[class*="field--"]
    const fieldContainers = formContainer.querySelectorAll('.field, .custom-question, [data-field]');
    fieldContainers.forEach((container, idx) => {
      const labelEl = container.querySelector('label, .field__label, .label');
      const label = labelEl ? (labelEl.textContent || '').trim().replace(/\s+/g, ' ') : '';
      const isRequired = Boolean(container.querySelector('.required, [aria-required="true"], .asterisk') || label.includes('*'));

      // Check for select2 or custom select
      const select2 = container.querySelector('.select2-container, select.select2-hidden-accessible');
      const input = container.querySelector('input:not([type="hidden"]), textarea, select');

      if (input instanceof HTMLElement) {
        const fieldId = input.id || input.getAttribute('name') || `gh_field_${idx}`;
        let fieldType: DetectedField['type'] = 'text';
        const tagName = input.tagName.toLowerCase();
        if (tagName === 'textarea') fieldType = 'textarea';
        else if (tagName === 'select' || select2) fieldType = 'select';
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
    return { status: 'failed', reason: res.failureReason || 'Failed to fill greenhouse control', interactionStarted: res.interactionStarted };
  }
}
