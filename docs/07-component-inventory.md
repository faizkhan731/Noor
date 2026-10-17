# Noor — Component Inventory

`S` = Server Component (default) · `C` = Client Component (`'use client'`, justified) ·
`P` = Primitive (shared, no domain knowledge)

A component is only allowed `C` if it needs state, refs, effects, event handlers or browser APIs. Where a
surface is mostly static with one interactive bit, the interactive bit is extracted as a leaf client
component so the parent stays on the server.

---

## 1. Primitives — `shared/ui` (shadcn, re-skinned to Noor tokens)

`Button` P · `IconButton` P · `Card` P · `Badge` P · `Avatar` P · `Input` P · `Textarea` P · `Label` P ·
`Select` C · `Combobox` C · `Checkbox` C · `RadioGroup` C · `Switch` C · `Slider` C · `RangeSlider` C ·
`Tabs` C · `Accordion` C · `Dialog` C · `Sheet` C · `Drawer` C · `Popover` C · `Tooltip` C ·
`DropdownMenu` C · `Command` C · `Calendar` C · `DatePicker` C · `Separator` P · `Progress` P ·
`Skeleton` P · `Toast/Toaster` C · `Alert` P · `Table` P · `Pagination` S · `Breadcrumb` S ·
`ScrollArea` C · `AspectRatio` P · `Collapsible` C · `HoverCard` C

Re-skin deltas from stock shadcn: radius scale, emerald-tinted shadows, gold focus accent on
destructive-adjacent actions, `Card` gains an `arch` variant, `Badge` gains `verified`/`gold` variants.

## 2. Islamic primitives — `shared/islamic`

| Component          | Type | Props                                                                    |
| ------------------ | ---- | ------------------------------------------------------------------------ |
| `Arch`             | P    | `variant: pointed\|ogee\|horseshoe`, `stroke?: gold`, `as`, `children`   |
| `GeometricPattern` | P    | `motif: rosette8\|girih\|zellige\|stars`, `opacity`, `fade`, `scale`     |
| `Muqarnas`         | P    | `tiers`, `flip`, `tone` — section divider                                |
| `GoldRule`         | P    | `width`, `diamond?: boolean`                                             |
| `ArabicQuote`      | S    | `arabic`, `translation`, `reference` (required — never unattributed)     |
| `SanadBadge`       | S    | `level`, `verifiedAt`, `size`, `showLabel` — honest dated tooltip (TS-8) |
| `CrescentMark`     | P    | brand mark used in logo + loaders                                        |
| `IslamicLoader`    | C    | rotating 8-fold rosette; respects reduced motion                         |

## 3. Motion — `shared/motion`

`variants.ts` (fadeUp, fadeIn, scaleIn, staggerContainer, slideIn, float) ·
`Reveal` C · `Stagger` C · `CountUp` C · `PageTransition` C · `ParallaxLayer` C · `MagneticButton` C ·
`ScrollProgress` C · `FloatingGlyphs` C

Every one of these calls `useReducedMotion()`. No `<motion.*>` element exists outside this folder except
inside a component that already imports from here.

## 4. Layout — `shared/layout`

`SiteHeader` S (+ `HeaderNav` C, `MobileNav` C, `UserMenu` C) · `SiteFooter` S ·
`Container` P · `Section` P (`overline`, `title`, `description`, `pattern?`) · `PageHeader` S ·
`DashboardShell` S · `DashboardSidebar` S (+ `SidebarNav` C) · `AdminShell` S · `AuthShell` S ·
`StickyBar` C (mobile CTA) · `Breadcrumbs` S

## 5. Feedback — `shared/feedback`

`EmptyState` S (arch illustration + primary action — never a dead end) ·
`ErrorState` S · `ScholarCardSkeleton` P · `ScholarListSkeleton` P · `ProfileSkeleton` P ·
`TableSkeleton` P · `StatSkeleton` P · `InlineSpinner` P · `Toaster` C

Skeletons mirror real component geometry exactly — same radii, same line counts, same avatar size.

## 6. Forms — `shared/forms`

`Form` C (react-hook-form + zodResolver) · `Field` C · `FormError` S · `SubmitButton` C
(`useFormStatus`) · `CityCombobox` C (async, debounced) · `CategorySelect` C · `MultiSelectChips` C ·
`SalaryRange` C · `AvailabilityGrid` C · `FileDropzone` C (client-side compress + crop) ·
`ImageCropper` C · `OtpInput` C (6-cell, paste-aware, auto-advance) · `PhoneInput` C ·
`RichTextLite` C (bio) · `TurnstileField` C

## 7. Feature — `features/scholars`

`ScholarCard` S · `ScholarListItem` S · `ScholarGrid` S · `FeaturedCarousel` C ·
`ProfileHero` S · `CredentialList` S · `ServiceList` S · `LanguageList` S · `AvailabilityDisplay` S ·
`VideoIntro` C (facade → player on click) · `SimilarScholars` S · `ShareSheet` C · `BookmarkButton` C ·
`ReportButton` C · `TitlePills` S · `RateDisplay` S · `ResponseStats` S

## 8. Feature — `features/search`

`HeroSearch` C · `CompactSearchBar` C · `FilterPanel` S (shell) with client leaves:
`CategoryFilter` C · `LocationFilter` C · `RadiusSlider` C · `LanguageFilter` C · `ExperienceFilter` C ·
`SalaryFilter` C · `RatingFilter` C · `ModeFilter` C · `VerifiedToggle` C · `TeachesGenderFilter` C ·
`ActiveFilterChips` C · `SortSelect` C · `ViewToggle` C · `MobileFilterSheet` C ·
`ResultsHeader` S · `ResultsGrid` S · `NoResults` S (with widen-radius / go-online recovery actions) ·
`RelatedSearches` S · `PopularCityGrid` S

## 9. Feature — `features/onboarding`

`RoleChooser` C · `OnboardingWizard` C · `StepShell` S · `StepProgress` S ·
`IdentityStep` C · `CredentialsStep` C · `ExpertiseStep` C · `ServicesStep` C · `LocationStep` C ·
`AvailabilityStep` C · `DocumentsStep` C · `BioStep` C · `ReviewStep` S ·
`CompletionMeter` S · `NextBestAction` S · `PublishToggle` C

## 10. Feature — `features/booking`

`EnquiryForm` C · `EnquirySheet` C · `StickyEnquiryBar` C · `RequestCallbackDialog` C ·
`BookingCard` S · `BookingList` S · `BookingDetail` S · `BookingTimeline` S ·
`BookingStatusBadge` S · `AcceptDeclineActions` C · `DeclineReasonDialog` C ·
`ConfirmTermsDialog` C · `CancelDialog` C · `ContactRevealPanel` S (renders locked state pre-accept)

## 11. Feature — `features/verification`

`VerificationStatusCard` S · `DocumentUploader` C · `DocumentList` S · `DocumentViewer` C
(signed URL, zoom, rotate, watermark) · `VerificationChecklist` C · `DecisionPanel` C ·
`ReasonCodeSelect` C · `VerificationTimeline` S · `SanadExplainer` S

## 12. Feature — `features/reviews`

`ReviewForm` C · `ReviewCard` S · `ReviewList` S · `RatingStars` P · `RatingBreakdown` S ·
`RatingDistribution` S · `ScholarReplyForm` C · `ReviewInvite` S · `ReportReviewDialog` C

## 13. Feature — `features/messaging`

`ConversationList` S · `ConversationItem` S · `MessageThread` C (realtime) · `MessageBubble` S ·
`MessageComposer` C · `TypingIndicator` C · `UnreadBadge` C · `RedactionNotice` S

## 14. Feature — `features/notifications`

`NotificationBell` C (realtime) · `NotificationCenter` C · `NotificationItem` S ·
`NotificationPreferences` C · `MarkAllRead` C

## 15. Feature — `features/admin`

`AdminStatCard` S · `AdminDataTable` C (sort/filter/paginate, URL-synced) · `VerificationQueue` S ·
`QueueRow` S · `SlaBadge` S · `UserTable` C · `ScholarTable` C · `BookingTable` C ·
`ReportQueue` S · `ModerationActions` C · `TestimonialEditor` C · `AnalyticsChart` C ·
`AuditLogTable` S · `ImpersonateBanner` S

## 16. Feature — `features/islamic` (utilities)

`HijriDate` S (server-computed via `Intl`, site-default India adjustment, footer) · `HijriToday` C
(companion date: renders the server text first, then the visitor's adjustment, anchored by AlAdhan) ·
`PrayerWidget` C (city from PostGIS coordinates + **user-selected calculation method**, Hanafi/Shafi'i
Asr, Hijri adjustment; AlAdhan with on-device `adhan` fallback and a source note — ADR-011) ·
`RamadanCountdown` C (same shifted calendar as `HijriToday`) · āyah of the day via `getVerseOfDay`
(server, `'use cache'`, curated sourced fallback) rendered by `ArabicQuote` · `NextPrayerPill` C

## 17. Marketing — `features/marketing`

`Hero` S · `HeroVisual` C · `TrustStrip` S · `HowItWorks` C (tabbed) · `StepCard` S ·
`TestimonialCarousel` C · `TestimonialCard` S · `FaqAccordion` C · `CtaBand` S ·
`NewsletterForm` C · `ContactForm` C · `PricingTable` S · `LogoCloud` S · `StatCounter` C

## 18. Emails — `src/emails`

`EmailLayout` · `OtpEmail` · `WelcomeSeeker` · `WelcomeScholar` · `EnquiryReceived` ·
`EnquiryAccepted` · `EnquiryDeclined` · `VerificationApproved` · `VerificationRejected` ·
`ReviewInvite` · `BookingReminder` · `OnboardingResume`

All built with React Email, using the same tokens (inlined), gold hairline, and a Hijri date in the
footer. Plain-text alternative generated for every template.

---

### Reuse rules (enforced in review)

1. If a visual pattern appears **twice**, it becomes a component. Three times without extraction fails review.
2. Domain components never take a raw DB row — they take a mapped view-model from `features/*/types`.
   This keeps a schema change from rippling into 30 components.
3. No component reaches for `createClient()` directly; data enters via props from a `queries/` function
   or a server action result.
4. No feature imports from another feature (ESLint `import/no-restricted-paths`).
5. Every list component ships with a matching skeleton in the same file directory.
