import { Component, computed, input } from '@angular/core';

export type BadgeKind =
  | 'Draft'
  | 'Submitted'
  | 'Approved'
  | 'Returned'
  | 'Active'
  | 'Inactive'
  | 'Pending'
  | 'Volunteer'
  | 'Admin';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  template: `
    <span
      role="status"
      class="inline-flex items-center gap-1.5 rounded-full font-label whitespace-nowrap"
      [class]="classes()"
    >
      @if (showDot()) {
        <span class="w-1.5 h-1.5 rounded-full shrink-0" [class]="dotClass()" aria-hidden="true"></span>
      }
      <span>{{ label() || status() }}</span>
    </span>
  `,
})
export class StatusBadgeComponent {
  readonly status = input.required<BadgeKind | string>();
  readonly label = input<string>('');
  readonly compact = input<boolean>(false);
  readonly showDot = input<boolean>(true);

  readonly classes = computed(() => {
    const pad = this.compact() ? 'px-2 py-0.5 text-label-sm' : 'px-2.5 py-1 text-label-md';
    switch (this.status()) {
      case 'Draft':
      case 'Pending':
        return `${pad} bg-amber-banner text-on-amber-banner`;
      case 'Submitted':
      case 'Admin':
        return `${pad} bg-primary-container text-on-primary-container`;
      case 'Approved':
      case 'Active':
        return `${pad} bg-emerald-container text-on-emerald-container`;
      case 'Returned':
        return `${pad} bg-error-container text-on-error-container`;
      case 'Inactive':
      case 'Volunteer':
      default:
        return `${pad} bg-surface-container text-on-surface-container`;
    }
  });

  readonly dotClass = computed(() => {
    switch (this.status()) {
      case 'Draft':
      case 'Pending':
        return 'bg-amber-accent';
      case 'Submitted':
      case 'Admin':
        return 'bg-primary';
      case 'Approved':
      case 'Active':
        return 'bg-emerald';
      case 'Returned':
        return 'bg-error';
      default:
        return 'bg-outline';
    }
  });
}
