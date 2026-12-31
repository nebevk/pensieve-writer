<script lang="ts">
  import Icon from "$lib/editor/Icon.svelte";
  import type { Notices } from "$lib/notices.svelte";
  import { t } from "$lib/ui.svelte";

  let {
    notices,
    home,
    zen,
    column,
    under,
    offer,
  }: {
    notices: Notices;
    /** On Home, where those that stay are said: over the tabs of the other views they would be in the way. */
    home: boolean;
    /** In Zen they stand beside the text, in the corner find doesn't open in. */
    zen: boolean;
    /** How wide the text in Zen is, in rem: they take the room beside it, as far as there is any. */
    column: number;
    /** Saving fails, and the window bar says why: they stand under that bar, not over it. */
    under: boolean;
    /** Something just done that she can take back for a few seconds. */
    offer: { text: string; onUndo: () => void; onClose: () => void } | null;
  } = $props();

  const shown = $derived(notices.list.filter((item) => home || !item.stays));
</script>

{#snippet close(onclick: () => void)}
  <button type="button" class="close" title={t("close")} aria-label={t("close")} {onclick}>
    <Icon name="x" />
  </button>
{/snippet}

<!-- Always there, so a screen reader hears what comes into it, and only that. Over windows such as Settings (20), under
     menus (30) and tips (40). Nothing moves, in Gentle mode or out of it. A press on one, its words or its ✕, leaves the
     keyboard where it is: on the page, or in the window under it, which Escape then still closes. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="notices"
  class:home
  class:zen
  class:under={under && !home && !zen}
  style:--column={`${column}rem`}
  role="status"
  aria-atomic="false"
  onmousedown={(event) => event.preventDefault()}
>
  {#if offer}
    <p class="notice">
      <span>{offer.text} <button type="button" class="notice-undo" onclick={offer.onUndo}>{t("undo")}</button></span>
      {@render close(offer.onClose)}
    </p>
  {/if}
  {#each shown as item (item.id)}
    <p class="notice"><span>{item.text}</span>{@render close(() => notices.close(item.id))}</p>
  {/each}
</div>

<style>
  /* Over the window bar's tabs, where she neither reads nor types, between the button to Home and the save words: a
     long one too. What is beside a slip can still be clicked. */
  .notices {
    position: absolute;
    top: 3px;
    left: 3rem;
    right: 21rem;
    z-index: 25;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: max-content;
    max-width: min(45rem, calc(100% - 24rem));
    margin-inline: auto;
    pointer-events: none;
  }

  .notices.under {
    top: calc(var(--pv-titlebar-h) + 3px);
  }

  /* At the foot of Home's header, 60px high, in the room above the greeting: what is in the header stays free. */
  .notices.home {
    top: 58px;
    left: 0;
    right: 0;
  }

  /* Over a window opened there they stand at its top, as in the other views, not on what is in it; the welcome leaves
     the header in use. */
  :global(.scrim:not(.stays)) ~ .notices.home {
    top: 3px;
  }

  .notices.zen {
    top: 10px;
    left: 10px;
    right: auto;
    align-items: flex-start;
    max-width: clamp(6rem, calc((100% - var(--column)) / 2 - 1.5rem), 11rem);
    margin: 0;
  }

  .notice {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0;
    padding: 5px 8px 5px 12px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-sm);
    background: var(--pv-chrome);
    color: var(--pv-text);
    font-size: var(--pv-text-md);
    line-height: 1.4;
    box-shadow: var(--pv-shadow-slip);
    overflow-wrap: anywhere;
    pointer-events: auto;
  }

  .close {
    display: grid;
    place-items: center;
    flex: none;
    border: 0;
    border-radius: var(--pv-radius-xs);
    padding: 2px;
    background: transparent;
    color: var(--pv-text-subtle);
  }

  .close :global(svg) {
    width: 13px;
    height: 13px;
  }

  .close:hover {
    background: var(--pv-selected);
  }

  .close:active {
    background: var(--pv-pressed);
  }

  .notice-undo {
    margin-left: 8px;
    border: 0;
    padding: 0;
    background: none;
    color: var(--pv-accent);
    font: inherit;
    font-weight: 600;
  }

  .notice-undo:hover {
    text-decoration: underline;
  }

  @media print {
    .notices {
      display: none;
    }
  }
</style>
