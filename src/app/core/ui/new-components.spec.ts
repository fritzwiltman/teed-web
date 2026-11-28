import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  PickerOption,
  TeeOption,
  UiAttention,
  UiCard,
  UiConfirmSheet,
  UiHeaderBand,
  UiIndexSheet,
  UiListRow,
  UiLogo,
  UiPickerSheet,
  UiSection,
  UiTeesChip,
  readIndex,
  teeDetail,
} from './index';

async function render<T>(host: new () => T) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(host);
  await fixture.whenStable();
  const settle = async () => {
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  };
  return {
    fixture,
    host: fixture.componentInstance,
    el: fixture.nativeElement as HTMLElement,
    settle,
  };
}
const dialog = (el: HTMLElement) => el.querySelector<HTMLElement>('[role=dialog]');

describe('ui-logo', () => {
  @Component({
    imports: [UiLogo],
    template: `<ui-logo [size]="40" /><ui-logo tone="band" [size]="20" />`,
  })
  class Host {}

  it('is the tee and "teed", with the gap at 15% of the word', async () => {
    const { el } = await render(Host);
    const [light, band] = [...el.querySelectorAll<HTMLElement>('ui-logo')];
    expect(light.getAttribute('aria-label')).toBe('teed');
    expect(light.querySelector('svg')).toBeTruthy();
    expect(light.textContent?.trim()).toBe('teed');
    expect(light.style.fontSize).toBe('40px');
    expect(light.style.gap).toBe('6px');
    expect(band.style.gap).toBe('3px');
    // White tee on the green band; green on a light screen.
    expect(band.classList).toContain('on-band');
    expect(light.classList).not.toContain('on-band');
  });
});

describe('ui-confirm-sheet', () => {
  @Component({
    imports: [UiConfirmSheet],
    template: `
      <ui-confirm-sheet
        [(open)]="open"
        title="Remove Charlie?"
        line="Scores he already entered stay on the scorecards."
        action="Remove Charlie"
        (confirmed)="yes.set(yes() + 1)"
      />
    `,
  })
  class Host {
    open = signal(true);
    yes = signal(0);
  }

  it('asks the question, says one honest line, and has a red button and Cancel', async () => {
    const { el, host, settle } = await render(Host);
    const sheet = dialog(el)!;
    expect(sheet.querySelector('h2')?.textContent).toBe('Remove Charlie?');
    expect(sheet.textContent).toContain('Scores he already entered stay on the scorecards.');
    const [red, cancel] = [...sheet.querySelectorAll<HTMLButtonElement>('button[ui-button]')];
    expect(red.textContent?.trim()).toBe('Remove Charlie');
    expect(red.classList).toContain('danger');
    expect(cancel.textContent?.trim()).toBe('Cancel');
    red.click();
    expect(host.yes()).toBe(1);
    cancel.click();
    await settle();
    expect(host.open()).toBe(false);
  });
});

describe('ui-attention', () => {
  @Component({
    imports: [UiAttention],
    template: `<p class="row">
      Charlie <ui-attention [reasons]="['No email yet', 'Not paid']" />
    </p>`,
  })
  class Host {}

  it('is one amber "!" whose tooltip floats beside it, leaving the row as it was', async () => {
    const { el, settle } = await render(Host);
    const mark = el.querySelector<HTMLButtonElement>('ui-attention button')!;
    expect(mark.textContent?.trim()).toBe('!');
    expect(mark.getAttribute('aria-label')).toBe('No email yet, Not paid');
    const height = el.querySelector<HTMLElement>('.row')!.getBoundingClientRect().height;
    mark.click();
    await settle();
    const tip = document.querySelector('.cdk-overlay-container [role=tooltip]');
    expect(tip?.textContent).toContain('No email yet');
    expect(tip?.textContent).toContain('Not paid');
    expect(el.querySelector('[role=tooltip]')).toBeNull(); // not inside the row
    expect(el.querySelector<HTMLElement>('.row')!.getBoundingClientRect().height).toBe(height);
    mark.click();
    await settle();
    expect(document.querySelector('.cdk-overlay-container [role=tooltip]')).toBeNull();
  });
});

describe('ui-picker-sheet', () => {
  const OPTIONS: PickerOption[] = [
    {
      value: 'palmer',
      title: 'PGA National Resort Palmer Course',
      detail: 'Palm Beach Gardens, FL',
    },
    { value: 'dunes', title: 'Palmetto Dunes · Arthur Hills', detail: 'Hilton Head Island, SC' },
    { value: 'par3', title: 'Palm Beach Par 3', detail: 'Palm Beach, FL' },
  ];
  @Component({
    imports: [UiPickerSheet],
    template: `
      <ui-picker-sheet
        [(open)]="open"
        title="Course"
        searchable
        addLabel="+ Add a course"
        [options]="options"
        [value]="value()"
        (picked)="value.set($event)"
        (added)="added.set(added() + 1)"
      />
    `,
  })
  class Host {
    open = signal(true);
    options = OPTIONS;
    value = signal<string | null>('palmer');
    added = signal(0);
  }
  const titles = (el: HTMLElement) =>
    [...el.querySelectorAll('.row .title')].map((t) => t.textContent?.trim());

  it('lists the options with the current one checked, and "+ Add a course" last', async () => {
    const { el } = await render(Host);
    expect(titles(el)).toEqual(OPTIONS.map((o) => o.title));
    expect(el.querySelector('.row[aria-selected=true] .title')?.textContent?.trim()).toBe(
      OPTIONS[0].title,
    );
    expect(el.querySelectorAll('.row')[3].textContent?.trim()).toBe('+ Add a course');
  });

  it('searches by name or place as you type, from a field focused as it opens', async () => {
    const { el, settle } = await render(Host);
    await settle();
    const search = el.querySelector<HTMLInputElement>('input[type=search]')!;
    expect(document.activeElement).toBe(search);
    search.value = 'palm beach';
    search.dispatchEvent(new Event('input'));
    await settle();
    expect(titles(el)).toEqual(['PGA National Resort Palmer Course', 'Palm Beach Par 3']);
    search.value = 'zzz';
    search.dispatchEvent(new Event('input'));
    await settle();
    expect(el.querySelector('.none')?.textContent).toContain('Nothing matches "zzz"');
  });

  it('picking closes it; "+ Add a course" too', async () => {
    const { el, host, settle } = await render(Host);
    el.querySelectorAll<HTMLButtonElement>('.row')[2].click();
    await settle();
    expect(host.value()).toBe('par3');
    expect(host.open()).toBe(false);
    host.open.set(true);
    await settle();
    el.querySelectorAll<HTMLButtonElement>('.row')[3].click();
    expect(host.added()).toBe(1);
  });
});

describe('ui-tees-chip', () => {
  const TEES: TeeOption[] = [
    { id: 'gold', name: 'Gold', yards: 6640, rating: 72.4, slope: 134 },
    { id: 'silver', name: 'Silver', yards: 6180, rating: 70.3, slope: 128 },
    { id: 'red', name: 'Red', yards: null, rating: null, slope: null },
  ];
  @Component({
    imports: [UiTeesChip],
    template: `<ui-tees-chip
      [tees]="tees"
      label="Matt's tees"
      [(value)]="value"
      [changed]="value() !== 'silver'"
    />`,
  })
  class Host {
    tees = TEES;
    value = signal<string | null>('silver');
  }

  it('reads like a dropdown, and opens a sheet of the tees with yards and rating / slope', async () => {
    const { el, host, settle } = await render(Host);
    const chip = el.querySelector<HTMLButtonElement>('.chip')!;
    expect(chip.textContent?.trim()).toBe('Silver');
    expect(chip.querySelector('ui-icon')).toBeTruthy();
    expect(chip.classList).not.toContain('changed');
    chip.click();
    await settle();
    const sheet = dialog(el)!;
    expect(sheet.querySelector('h2')?.textContent).toBe("Matt's tees");
    expect([...sheet.querySelectorAll('.row .detail')].map((d) => d.textContent)).toEqual([
      '6,640 yds · 72.4 / 134',
      '6,180 yds · 70.3 / 128',
      'No rating',
    ]);
    sheet.querySelectorAll<HTMLButtonElement>('.row')[0].click();
    await settle();
    expect(host.value()).toBe('gold');
    expect(chip.textContent?.trim()).toBe('Gold');
    expect(chip.classList).toContain('changed');
  });

  it('words a tee the same everywhere', () => {
    expect(teeDetail(TEES[1])).toBe('6,180 yds · 70.3 / 128');
  });
});

describe('ui-index-sheet', () => {
  @Component({
    imports: [UiIndexSheet],
    template: `<ui-index-sheet
      [(open)]="open"
      name="Charlie"
      [value]="value"
      (saved)="saved.set($event)"
    />`,
  })
  class Host {
    open = signal(true);
    value: number | null = null;
    saved = signal<number | null | undefined>(undefined);
  }

  it('asks for one number on the decimal keypad, checks it, and hands it back', async () => {
    const { el, host, settle } = await render(Host);
    await settle();
    const sheet = dialog(el)!;
    expect(sheet.querySelector('h2')?.textContent).toBe("Charlie's handicap index");
    const input = sheet.querySelector<HTMLInputElement>('input')!;
    expect(input.getAttribute('inputmode')).toBe('decimal');
    const submit = async (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      sheet.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    };
    await submit('60');
    expect(sheet.querySelector('[role=alert]')?.textContent).toContain('up to 54.0');
    expect(host.saved()).toBeUndefined();
    await submit('16.94');
    expect(host.saved()).toBe(16.9);
    await submit('+1.2');
    expect(host.saved()).toBe(-1.2);
  });

  it('reads an index as typed', () => {
    expect(readIndex('')).toBeNull();
    expect(readIndex(' 18.6 ')).toBe(18.6);
    expect(readIndex('+2')).toBe(-2);
    expect(readIndex('abc')).toBe('invalid');
    expect(readIndex('55')).toBe('invalid');
  });
});

describe('ui-header-band: the trip line and a tappable title', () => {
  @Component({
    imports: [UiHeaderBand],
    template: `
      <ui-header-band
        label="Round 4 · Mon, Oct 12"
        title="Hole 7"
        titleTap
        (titleTapped)="tapped.set(tapped() + 1)"
      />
    `,
  })
  class Host {
    tapped = signal(0);
  }

  it('shows the trip line as a plain label (no switcher), and the title opens the hole picker', async () => {
    const { el, host } = await render(Host);
    expect(el.querySelector('p.label')?.textContent).toBe('Round 4 · Mon, Oct 12');
    expect(el.querySelector('.bar button')).toBeNull();
    el.querySelector<HTMLButtonElement>('h1 button')!.click();
    expect(host.tapped()).toBe(1);
  });
});

describe('ui-section: the heading above its card', () => {
  @Component({
    imports: [UiSection, UiCard],
    template: `
      <ui-section
        title="House rules"
        note="90%"
        [editable]="editable()"
        (opened)="opened.set(opened() + 1)"
      >
        <ui-card><p>Allowance</p></ui-card>
      </ui-section>
    `,
  })
  class Host {
    editable = signal(false);
    opened = signal(0);
  }

  it('puts the 24px heading and its note above the card, never inside it', async () => {
    const { el } = await render(Host);
    const section = el.querySelector('ui-section')!;
    expect(section.firstElementChild?.tagName).toBe('UI-SECTION-HEAD');
    expect(section.querySelector('ui-section-head h2')?.textContent).toBe('House rules');
    expect(section.querySelector('ui-section-head .note')?.textContent).toBe('90%');
    expect(section.querySelector('ui-card ui-section-head')).toBeNull();
    expect(getComputedStyle(section.querySelector('h2')!).fontSize).toBe('24px');
  });

  it('for organizers, the heading is a button with a chevron that opens the section', async () => {
    const { el, host, fixture } = await render(Host);
    expect(el.querySelector('ui-section button')).toBeNull();
    host.editable.set(true);
    await fixture.whenStable();
    const head = el.querySelector<HTMLButtonElement>('ui-section > button')!;
    expect(head.querySelector('ui-icon')).toBeTruthy();
    head.click();
    expect(host.opened()).toBe(1);
  });
});

describe('ui-list-row: disclosure', () => {
  @Component({
    imports: [UiListRow],
    template: `<button
      ui-list-row
      type="button"
      title="Blue tees"
      [expanded]="open()"
      (click)="open.set(!open())"
    ></button>`,
  })
  class Host {
    open = signal(false);
  }

  it('points right while closed and turns down when open', async () => {
    const { el, settle } = await render(Host);
    const row = el.querySelector<HTMLButtonElement>('button')!;
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(row.querySelector('.chevron')?.classList).not.toContain('open');
    row.click();
    await settle();
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(row.querySelector('.chevron')?.classList).toContain('open');
  });
});
