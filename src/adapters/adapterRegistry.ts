import { FormAdapter } from './types';
import { GoogleFormsAdapter } from './googleForms/googleFormsAdapter';
import { MicrosoftFormsAdapter } from './microsoftForms/microsoftFormsAdapter';
import { ZohoFormsAdapter } from './zohoForms/zohoFormsAdapter';
import { ZohoRecruitAdapter } from './zohoRecruit/zohoRecruitAdapter';
import { KekaAdapter } from './keka/kekaAdapter';
import { GreenhouseAdapter } from './greenhouse/greenhouseAdapter';
import { LeverAdapter } from './lever/leverAdapter';
import { WorkdayAdapter } from './workday/workdayAdapter';
import { AshbyAdapter } from './ashby/ashbyAdapter';

export class AdapterRegistry {
  private adapters: FormAdapter[] = [];

  constructor() {
    this.register(new GoogleFormsAdapter());
    this.register(new MicrosoftFormsAdapter());
    this.register(new ZohoFormsAdapter());
    this.register(new ZohoRecruitAdapter());
    this.register(new KekaAdapter());
    this.register(new GreenhouseAdapter());
    this.register(new LeverAdapter());
    this.register(new WorkdayAdapter());
    this.register(new AshbyAdapter());
  }

  public register(adapter: FormAdapter): void {
    this.adapters.push(adapter);
  }

  public findAdapter(url: string, document: Document): FormAdapter | null {
    for (const adapter of this.adapters) {
      if (adapter.canHandle(url, document)) {
        return adapter;
      }
    }
    return null;
  }
}

export const adapterRegistry = new AdapterRegistry();
