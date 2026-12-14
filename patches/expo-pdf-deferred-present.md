# expo-pdf: present the page only after it is fitted

Optional native change for `@kishannareshpal/expo-pdf` 0.3.2. It is **not** applied. The sheet viewer hides the PDF in JavaScript until load, under a theme-colored blank page (`components/display/ExpoPdfSheetMusicViewer.tsx`). Reapply the edits below only if that cover is not enough and `onLoadComplete` still fires before the page has its final scale and padding.

These edits sit on top of the existing scroll patch in `patches/@kishannareshpal+expo-pdf+0.3.2.patch`. After editing `node_modules/@kishannareshpal/expo-pdf`, regenerate that patch from the package (this repo uses Bun, so `patch-package` will not run until a npm or yarn lockfile exists).

## Why

On iOS, assigning `pdfView.document` paints a white page at scale 1 immediately. `PDFViewDocumentChanged` then emits `onLoadComplete` on the next main-queue turn. `scaleToFit` (width fit and content padding) is a separate async turn, so the load event can mean "document assigned" rather than "page is in its final frame." Android can show the same white canvas before `onLoad`.

This change keeps the native view at alpha 0, scales and applies the invert filter, then reveals and emits load.

## iOS: `ios/KJExpoPdfView.swift`

Add state next to the other private flags:

```swift
private var didPresentDocument: Bool = false
private var presentAttempts: Int = 0
```

In `init`, after `self.pdfView.backgroundColor = .clear`:

```swift
self.pdfView.pageShadowsEnabled = false
self.pdfView.alpha = 0
```

At the end of `layoutSubviews`, after `self.isFirstLayoutComplete = true`:

```swift
if self.pdfView.document != nil && !self.didPresentDocument {
  self.presentLoadedDocument()
}
```

At the start of a successful `setUri`, before `self.reloadPdf()`:

```swift
self.didPresentDocument = false
self.presentAttempts = 0
self.pdfView.alpha = 0
```

Replace `handleDocumentChanged` with a call into the presenter, and add the presenter:

```swift
@objc private func handleDocumentChanged() {
  self.presentLoadedDocument()
}

/// Scales the document into its padded frame, then reveals it and emits load.
/// PDFView otherwise paints at scale 1 (a white, unpadded page) for a frame
/// before `scaleToFit` runs.
private func presentLoadedDocument() {
  guard !self.didPresentDocument, self.pdfView.document != nil else { return }

  DispatchQueue.main.async {
    guard !self.didPresentDocument, let document = self.pdfView.document else { return }

    let hasBounds = self.pdfView.bounds.width > 0 && self.pdfView.bounds.height > 0
    if !hasBounds || self.pdfView.currentPage == nil {
      self.presentAttempts += 1
      if self.presentAttempts < 10 {
        self.presentLoadedDocument()
      }
      return
    }

    self.ensureScrollOffsetObservation()
    self.pdfView.documentScrollView?.backgroundColor = .clear
    self.pdfView.scaleToFit(
      contentPadding: self.contentPadding,
      fitMode: self.fitMode,
      resetScrollOffset: true
    )
    self.pdfView.layer.compositingFilter = self.isPageColorInverted ? "differenceBlendMode" : nil
    self.didPresentDocument = true
    self.presentAttempts = 0
    self.pdfView.alpha = 1
    self.emitScrollEvent()
    self.onLoadComplete([
      "pageCount": document.pageCount
    ])
  }
}
```

In `reloadPdf`, replace the `autoScale(resetScrollOffset: true)` call that follows `self.pdfView.document = document` with:

```swift
self.didPresentDocument = false
self.presentAttempts = 0
self.pdfView.alpha = 0
self.pdfView.document = document
self.presentLoadedDocument()
```

In `ensureScrollOffsetObservation`, before `addObserver`:

```swift
scrollView.backgroundColor = .clear
```

Leave `autoScale` itself in place. `layoutSubviews` still uses it for rotation.

## Android: `android/src/main/java/com/kishannareshpal/expopdf/KJExpoPdfView.kt`

In `init`, after `setBackgroundColor(Color.TRANSPARENT)`:

```kotlin
this.pdfView.alpha = 0f
```

At the start of `reloadPdf()`:

```kotlin
this.pdfView.alpha = 0f
```

Inside `.onLoad`, after `scrollToTop(false)` and before `emitScrollEvent()`:

```kotlin
this.pdfView.alpha = 1f
```

`private var uri` stays `Uri? = null`. An earlier copy of the scroll patch had changed that to `nil`, which is not valid Kotlin.
