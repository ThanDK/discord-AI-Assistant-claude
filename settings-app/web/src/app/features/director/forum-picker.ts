import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { API, ForumPosts } from '../../../../../lib/contract/app';
import { ApiClient } from '../../core/api/api-client';
import { PROGRESS } from '../../core/i18n/director';
import { ago } from '../../core/i18n/text';
import { type ForumChoice, noPosts, postsMatching, readCount, withMode, withPost, withPosts, withTag } from './progress-rooms-draft';

// Which posts of one listed forum a round reads (ADR-018 D4): every post (the default, a new one included), the
// posts with a chosen tag, or the chosen posts only. The posts are asked of Discord when this opens, not with the
// list of rooms: each hundred archived posts is one request. The choice is saved with the list.
@Component({
  selector: 'app-forum-picker',
  imports: [MatButtonModule, MatButtonToggleModule, MatCheckboxModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-button-toggle-group hideSingleSelectionIndicator [value]="mode()" (change)="changed.emit(withMode(choice(), $event.value))" [attr.aria-label]="t.pickPosts">
      <mat-button-toggle value="all">{{ t.forumModes.all }}</mat-button-toggle>
      <mat-button-toggle value="tags">{{ t.forumModes.tags }}</mat-button-toggle>
      <mat-button-toggle value="posts">{{ t.forumModes.posts }}</mat-button-toggle>
    </mat-button-toggle-group>
    @if (error()) {
      <p class="hint">{{ t.postsFailed(error()) }}</p>
    } @else if (data(); as d) {
      <p class="hint">{{ t.forumCount(d.posts.length, d.deep) }} · {{ t.forumReads(read()) }}</p>
      @if (mode() === 'tags') {
        @if (d.tags.length) {
          <div class="choices">
            @for (g of d.tags; track g.id) {
              <mat-checkbox [checked]="choice()?.tags?.includes(g.id) ?? false" (change)="changed.emit(withTag(choice(), g.id))">{{ g.name }}</mat-checkbox>
            }
          </div>
        } @else { <p class="hint">{{ t.forumNoTags }}</p> }
      }
      @if (mode() === 'posts') {
        <p class="hint">{{ t.forumNewPostsWait }}</p>
        <!-- ADR-020 A5: a forum of 300 posts on a phone. The filter only hides: a hidden post keeps its tick. -->
        <div class="btn-row">
          <input class="plain-input" type="search" autocomplete="off" [value]="query()" [placeholder]="t.postsFilter" [attr.aria-label]="t.postsFilter" (input)="query.set($any($event.target).value)" />
          <button matButton type="button" [disabled]="allShownPicked()" (click)="changed.emit(withPosts(choice(), shownIds()))">{{ t.pickShown }}</button>
          <button matButton type="button" [disabled]="!choice()?.posts?.length" (click)="changed.emit(noPosts(choice()))">{{ t.pickNone }}</button>
        </div>
        @if (query().trim()) { <p class="hint">{{ t.postsShown(shown().length, d.posts.length) }}</p> }
        <div class="choices">
          @for (p of shown(); track p.id) {
            <mat-checkbox [checked]="choice()?.posts?.includes(p.id) ?? false" (change)="changed.emit(withPost(choice(), p.id))">{{ p.name }} · {{ t.lastActive(ago(p.lastAt)) }}@if (p.archived) { · {{ t.archived }} }</mat-checkbox>
          } @empty {
            <p class="hint">{{ t.postsNone }}</p>
          }
        </div>
      }
    } @else {
      <p class="hint">{{ t.loadingPosts }}</p>
    }
  `,
})
export class ForumPicker implements OnInit {
  private readonly api = inject(ApiClient);
  protected readonly t = PROGRESS;
  protected readonly withMode = withMode;
  protected readonly withTag = withTag;
  protected readonly withPost = withPost;
  protected readonly withPosts = withPosts;
  protected readonly noPosts = noPosts;
  protected readonly ago = ago;
  readonly forum = input.required<string>();
  readonly choice = input<ForumChoice | undefined>(undefined);
  readonly changed = output<ForumChoice>();
  protected readonly data = signal<ForumPosts | null>(null);
  protected readonly error = signal('');
  protected readonly mode = computed(() => this.choice()?.mode ?? 'all');
  protected readonly read = computed(() => readCount(this.choice(), this.data()?.posts ?? []));
  // What the filter box has typed, and the posts it leaves on the list.
  protected readonly query = signal('');
  protected readonly shown = computed(() => postsMatching(this.data()?.posts ?? [], this.query()));
  protected readonly shownIds = computed(() => this.shown().map(p => p.id));
  protected readonly allShownPicked = computed(() => this.shownIds().every(id => this.choice()?.posts?.includes(id) ?? false));

  ngOnInit(): void {
    void this.api.send('GET', API.progressForum(this.forum()), ForumPosts).then(d => this.data.set(d), e => this.error.set(e instanceof Error ? e.message : String(e)));
  }
}
