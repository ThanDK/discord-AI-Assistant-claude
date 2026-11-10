import { ChangeDetectionStrategy, Component, Directive, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { SHELL } from '../i18n/text';
import ICONS from './icons.svg';

// A picture from Discord, or the first letter of the name when there is none.
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (url(); as u) {
      <img class="avatar" [class.lg]="large()" [src]="u" alt="" referrerpolicy="no-referrer" loading="lazy" />
    } @else {
      <span class="avatar" [class.lg]="large()">{{ letter() }}</span>
    }
  `,
})
export class Avatar {
  readonly url = input<string | null | undefined>();
  readonly name = input<string | null | undefined>();
  readonly large = input(false);
  protected readonly letter = computed(() => (this.name() || '?').trim().charAt(0).toUpperCase() || '?');
}

// One icon from icons.svg beside this file. A file of our own, because the app's CSP blocks icon fonts. It
// goes through the build (angular.json loader), so its name holds a hash and browsers keep it (docs/ADR-006).
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use [attr.href]="href()" /></svg>`,
})
export class Icon {
  readonly name = input.required<string>();
  protected readonly href = computed(() => `${ICONS}#${this.name()}`);
}

// An icon in a tinted square: what a page, a number or a pop-up is about. `kind` colours it (warn, danger,
// ok, plain), `large` is for the pages before signing in.
@Component({
  selector: 'app-chip',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="chip-icon" [class]="kind()" [class.lg]="large()"><app-icon [name]="icon()" /></span>`,
})
export class Chip {
  readonly icon = input.required<string>();
  readonly kind = input('');
  readonly large = input(false);
}

// The ? beside a title. Long explanations stay out of the way until someone asks: the page says where the
// text goes, with <app-help #h /> and @if (h.open()) { ... }.
@Component({
  selector: 'app-help',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button" class="help-button" [class.on]="open()" [attr.aria-label]="label" [attr.aria-expanded]="open()" [title]="label" (click)="open.set(!open())"><app-icon name="help" /></button>`,
})
export class Help {
  readonly open = signal(false);
  protected readonly label = SHELL.help;
}

// Nothing to show yet: what is missing, in one line, then what to do about it. Buttons go inside.
@Component({
  selector: 'app-empty',
  imports: [Chip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="empty"><app-chip [icon]="icon()" kind="plain" /><b>{{ title() }}</b>@if (hint()) { <span class="hint">{{ hint() }}</span> }<ng-content /></div>`,
})
export class Empty {
  readonly title = input.required<string>();
  readonly hint = input<string | undefined>();
  readonly icon = input('info');
}

// A text box that follows a value, except while someone is typing in it: a poll or another owner's save
// never moves the caret or wipes half a number. It catches up when the box loses focus.
@Directive({ selector: 'input[appLive], textarea[appLive]', host: { '(blur)': 'sync()' } })
export class LiveValue {
  readonly appLive = input.required<string>();
  private readonly el = inject<ElementRef<HTMLInputElement | HTMLTextAreaElement>>(ElementRef).nativeElement;

  constructor() {
    effect(() => {
      const v = this.appLive();
      if (document.activeElement !== this.el) this.el.value = v;
    });
  }

  protected sync(): void {
    this.el.value = this.appLive();
  }
}
