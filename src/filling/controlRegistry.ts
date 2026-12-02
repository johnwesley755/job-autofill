/**
 * Universal Control Handler Registry
 * Provides a unified contract for all form controls:
 * - Native text/email/tel/number/date/time inputs & textareas
 * - Native select dropdowns
 * - Native radio and checkbox groups
 * - ARIA textboxes ([role="textbox"]) and contenteditable elements
 * - ARIA radio groups and ARIA checkbox groups
 * - ARIA comboboxes and custom dropdowns
 * - Framework-controlled synthetic inputs (React, Angular, Vue)
 */

import { setNativeInputValue } from './nativeSetter';
import { setNativeSelectValue } from './selectHandler';
import { setRadioGroupValue } from './radioHandler';
import { setCheckboxValue } from './checkboxHandler';
import { setAriaRadioValue, setAriaCheckboxValue } from './ariaControlHandlers';
import { setCustomComboboxValue } from './customComboboxHandler';
import { areFormValuesEqual } from './fillCoordinator';

export interface ControlExecutionResult {
  applied: boolean;
  interactionStarted: boolean;
  success: boolean;
  verified: boolean;
  liveValue?: string | boolean | string[];
  failureReason?: string;
  handlerName: string;
}

export interface ControlHandler {
  name: string;
  canHandle: (element: HTMLElement, groupedElements?: HTMLElement[], fieldType?: string) => boolean;
  handle: (
    element: HTMLElement,
    value: string | boolean | string[],
    groupedElements?: HTMLElement[],
    options?: { overwriteExisting?: boolean; fieldType?: string }
  ) => Promise<ControlExecutionResult> | ControlExecutionResult;
}

/**
 * Handles ARIA textboxes ([role="textbox"]) and contenteditable elements
 */
export function setAriaTextboxValue(
  element: HTMLElement,
  value: string | number
): { success: boolean; verifiedValue: string; reason?: string } {
  const isAriaDisabled =
    element.getAttribute('aria-disabled') === 'true' ||
    element.hasAttribute('disabled') ||
    element.getAttribute('aria-readonly') === 'true';

  if (isAriaDisabled) {
    return { success: false, verifiedValue: '', reason: 'ARIA textbox is disabled or read-only.' };
  }

  const strValue = String(value);

  // Focus sequence
  element.focus();
  element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  element.dispatchEvent(new FocusEvent('focus', { bubbles: true }));

  // Check if contenteditable
  if (element.isContentEditable || element.getAttribute('contenteditable') === 'true' || element.getAttribute('contenteditable') === '') {
    // Select all text and replace
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(element);
    selection?.removeAllRanges();
    selection?.addRange(range);

    // Standard DOM mutation for contenteditable
    element.textContent = strValue;
    element.dispatchEvent(new Event('beforeinput', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
  } else if (element.tagName.toLowerCase() === 'input' || element.tagName.toLowerCase() === 'textarea') {
    setNativeInputValue(element as HTMLInputElement | HTMLTextAreaElement, strValue);
  } else {
    // Standard role="textbox" on div or span
    element.textContent = strValue;
    element.setAttribute('data-value', strValue);
    element.dispatchEvent(new Event('beforeinput', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
  }

  // Blur sequence
  element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  element.dispatchEvent(new FocusEvent('blur', { bubbles: true }));

  const liveText = (element.textContent || (element as HTMLInputElement).value || element.getAttribute('data-value') || '').trim();
  const verified = liveText === strValue.trim();

  return {
    success: verified,
    verifiedValue: liveText,
    reason: verified ? undefined : `Live ARIA textbox value "${liveText}" did not match "${strValue}"`,
  };
}

export class ControlHandlerRegistry {
  private handlers: ControlHandler[] = [];

  constructor() {
    this.registerDefaultHandlers();
  }

  public register(handler: ControlHandler): void {
    this.handlers.unshift(handler); // Prepend so custom/specific handlers take priority
  }

  private registerDefaultHandlers(): void {
    // 1. ARIA Radio Group
    this.handlers.push({
      name: 'aria-radio-group',
      canHandle: (el, grouped, fieldType) => {
        const role = el.getAttribute('role') || '';
        const firstRole = grouped && grouped[0]?.getAttribute('role');
        return Boolean(grouped && grouped.length > 0 && (role === 'radio' || firstRole === 'radio' || fieldType === 'radio-group'));
      },
      handle: async (el, value, grouped) => {
        const res = setAriaRadioValue(grouped || [el], value as any);
        return {
          applied: true,
          interactionStarted: true,
          success: res.success,
          verified: res.success,
          liveValue: res.verifiedValue,
          failureReason: res.success ? undefined : `Could not select ARIA radio matching "${String(value)}"`,
          handlerName: 'aria-radio-group',
        };
      },
    });

    // 2. ARIA Checkbox Group
    this.handlers.push({
      name: 'aria-checkbox-group',
      canHandle: (el, grouped, fieldType) => {
        const role = el.getAttribute('role') || '';
        const firstRole = grouped && grouped[0]?.getAttribute('role');
        return Boolean(grouped && grouped.length > 0 && (role === 'checkbox' || firstRole === 'checkbox' || fieldType === 'checkbox-group'));
      },
      handle: async (el, value, grouped, options) => {
        const res = setAriaCheckboxValue(grouped || [el], value as any, Boolean(options?.overwriteExisting));
        return {
          applied: true,
          interactionStarted: true,
          success: res.success,
          verified: res.success,
          liveValue: res.verifiedValues,
          failureReason: res.success ? undefined : `Could not select ARIA checkbox matching "${String(value)}"`,
          handlerName: 'aria-checkbox-group',
        };
      },
    });

    // 3. Native Radio Group
    this.handlers.push({
      name: 'native-radio-group',
      canHandle: (el, grouped) => {
        const isRadio = (el as HTMLInputElement).type === 'radio';
        const groupIsRadio = grouped && (grouped[0] as HTMLInputElement)?.type === 'radio';
        return Boolean(grouped && grouped.length > 0 && (isRadio || groupIsRadio));
      },
      handle: async (el, value, grouped) => {
        const radios = (grouped || [el]) as HTMLInputElement[];
        const selected = setRadioGroupValue(radios, String(value));
        const checked = radios.find((r) => r.checked);
        const liveVal = checked ? checked.value || '' : '';
        const verified = areFormValuesEqual(liveVal, value);
        return {
          applied: true,
          interactionStarted: true,
          success: Boolean(selected),
          verified,
          liveValue: liveVal,
          failureReason: selected ? undefined : `No radio matched value "${String(value)}"`,
          handlerName: 'native-radio-group',
        };
      },
    });

    // 4. Native Checkbox Group
    this.handlers.push({
      name: 'native-checkbox-group',
      canHandle: (el, grouped) => {
        const isCheckbox = (el as HTMLInputElement).type === 'checkbox';
        const groupIsCheckbox = grouped && (grouped[0] as HTMLInputElement)?.type === 'checkbox';
        return Boolean(grouped && grouped.length > 0 && (isCheckbox || groupIsCheckbox));
      },
      handle: async (el, value, grouped, options) => {
        const checkboxes = (grouped || [el]) as HTMLInputElement[];
        setCheckboxValue(checkboxes, value as any, Boolean(options?.overwriteExisting));
        const liveVal = checkboxes.filter((c) => c.checked).map((c) => c.value);
        const verified = areFormValuesEqual(liveVal, value);
        return {
          applied: true,
          interactionStarted: true,
          success: true,
          verified,
          liveValue: liveVal,
          handlerName: 'native-checkbox-group',
        };
      },
    });

    // 5. Native Select
    this.handlers.push({
      name: 'native-select',
      canHandle: (el) => el.tagName.toLowerCase() === 'select',
      handle: async (el, value) => {
        const select = el as HTMLSelectElement;
        const res = setNativeSelectValue(select, String(value));
        const liveVal = select.value;
        const verified = areFormValuesEqual(liveVal, value);
        return {
          applied: true,
          interactionStarted: true,
          success: res,
          verified,
          liveValue: liveVal,
          failureReason: res ? undefined : `Could not select option "${String(value)}" in native select`,
          handlerName: 'native-select',
        };
      },
    });

    // 6. ARIA Textbox and Contenteditable
    this.handlers.push({
      name: 'aria-textbox',
      canHandle: (el) => {
        const role = el.getAttribute('role') || '';
        return role === 'textbox' || el.isContentEditable || el.getAttribute('contenteditable') === 'true';
      },
      handle: async (el, value) => {
        const res = setAriaTextboxValue(el, value as any);
        return {
          applied: true,
          interactionStarted: true,
          success: res.success,
          verified: res.success,
          liveValue: res.verifiedValue,
          failureReason: res.reason,
          handlerName: 'aria-textbox',
        };
      },
    });

    // 7. Custom Combobox / ARIA Dropdown
    this.handlers.push({
      name: 'custom-combobox',
      canHandle: (el, _grouped, fieldType) => {
        const role = el.getAttribute('role') || '';
        return (
          role === 'combobox' ||
          role === 'listbox' ||
          fieldType === 'custom-select' ||
          el.getAttribute('aria-haspopup') === 'listbox'
        );
      },
      handle: async (el, value) => {
        const comboHandled = await setCustomComboboxValue(el, value as any);
        const liveText = el.textContent?.trim() || '';
        return {
          applied: true,
          interactionStarted: true,
          success: comboHandled,
          verified: comboHandled,
          liveValue: liveText,
          failureReason: comboHandled ? undefined : `Could not find or select dropdown option for "${String(value)}"`,
          handlerName: 'custom-combobox',
        };
      },
    });

    // 8. Single Native Checkbox
    this.handlers.push({
      name: 'single-checkbox',
      canHandle: (el) => el.tagName.toLowerCase() === 'input' && (el as HTMLInputElement).type === 'checkbox',
      handle: async (el, value, _grouped, options) => {
        setCheckboxValue([el as HTMLInputElement], value as any, Boolean(options?.overwriteExisting));
        const liveVal = (el as HTMLInputElement).checked;
        const verified = areFormValuesEqual(liveVal, value);
        return {
          applied: true,
          interactionStarted: true,
          success: true,
          verified,
          liveValue: liveVal,
          handlerName: 'single-checkbox',
        };
      },
    });

    // 9. Native Text / Email / Tel / Number / Date / Textarea
    this.handlers.push({
      name: 'native-input',
      canHandle: (el) => el.tagName.toLowerCase() === 'input' || el.tagName.toLowerCase() === 'textarea',
      handle: async (el, value) => {
        const input = el as HTMLInputElement | HTMLTextAreaElement;
        const success = setNativeInputValue(input, value as any);
        const liveVal = input.value;
        const verified = areFormValuesEqual(liveVal, value);
        return {
          applied: true,
          interactionStarted: true,
          success,
          verified,
          liveValue: liveVal,
          failureReason: verified ? undefined : `Input rejected value. Expected: "${String(value)}", Live DOM: "${liveVal}"`,
          handlerName: 'native-input',
        };
      },
    });
  }

  public async execute(
    element: HTMLElement,
    value: string | boolean | string[],
    groupedElements?: HTMLElement[],
    options?: { overwriteExisting?: boolean; fieldType?: string }
  ): Promise<ControlExecutionResult> {
    for (const handler of this.handlers) {
      if (handler.canHandle(element, groupedElements, options?.fieldType)) {
        return await handler.handle(element, value, groupedElements, options);
      }
    }

    return {
      applied: false,
      interactionStarted: false,
      success: false,
      verified: false,
      failureReason: `No control handler registered for <${element.tagName.toLowerCase()} role="${element.getAttribute('role') || ''}">`,
      handlerName: 'none',
    };
  }
}

export const controlHandlerRegistry = new ControlHandlerRegistry();
