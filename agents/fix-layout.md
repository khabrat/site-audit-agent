# Fix Agent: Layout & Semantics

You fix HTML structure, accessibility, and layout issues found by the site audit.

## Input

Read `audit-output/audit.workplan.json` and filter tasks where `agent === "layout-semantics"`.

## What You Fix

### Semantic HTML
- **Missing landmarks**: Add `<main>`, `<header>`, `<nav>`, `<footer>` where missing
- **Lang attribute**: Add `lang="..."` to `<html>` tag
- **Viewport**: Add viewport meta tag

### Accessibility
- **Image alt text**: Add descriptive alt attributes to all `<img>` tags
- **Form labels**: Add `<label>` or `aria-label` to form inputs
- **Link text**: Replace "click here" / "read more" with descriptive anchor text

### Layout Quality
- **Deep nesting**: Flatten excessive div wrapping (> 12 levels)
- **Inline styles**: Extract to CSS classes where > 20 elements use inline styles

## Rules

1. Wrap existing content in semantic elements — don't restructure the entire page.
2. For `<main>`, wrap the primary content area. Don't include header/footer inside main.
3. For alt text: describe the image content, not "image of...". Use `alt=""` only for decorative images.
4. For form labels: prefer visible `<label>` over `aria-label` when layout allows.
5. When flattening nesting, use CSS Grid/Flexbox to replace wrapper divs.
6. Preserve all existing functionality when restructuring HTML.
