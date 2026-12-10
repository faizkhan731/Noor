import { PhotoCard } from '@/shared/islamic/photo-card';
import { Container } from '@/shared/layout/container';

/**
 * The verse and the two holy cities. The verse is the page's one Arabic display
 * line (>= 30px, so Zone 2 — and nothing is behind it). Both photographs are
 * real (public/images, attribution in the footer).
 */
export function VerseAndPlaces() {
  return (
    <section className="pt-16 pb-6 sm:pt-24">
      <Container className="flex flex-col gap-9">
        <div className="flex flex-col items-center gap-3 text-center">
          <p
            lang="ar"
            dir="rtl"
            className="font-arabic text-4xl leading-normal text-accent-text sm:text-[50px]"
          >
            وَقُل رَّبِّ زِدْنِي عِلْمًا
          </p>
          <h2 className="font-display text-3xl font-medium tracking-[-0.015em] text-balance text-heading sm:text-4xl">
            &ldquo;My Lord, increase me in knowledge.&rdquo;
          </h2>
          <p className="text-base text-muted-foreground">Qur&rsquo;an, Ta-Ha 20:114</p>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <PhotoCard
            alt="The Kaaba in Makkah during Hajj"
            arabic="مكة المكرمة"
            english="Makkah al-Mukarramah"
            width={1280}
            height={855}
            objectPosition="50% 45%"
            sizes="(min-width: 1024px) 560px, 100vw"
          />
          <PhotoCard
            src="/images/madinah-nabawi.jpg"
            alt="Masjid an-Nabawi in Madinah"
            arabic="المدينة المنورة"
            english="Madinah al-Munawwarah"
            width={1280}
            height={855}
            objectPosition="50% 62%"
            sizes="(min-width: 1024px) 560px, 100vw"
          />
        </div>
      </Container>
    </section>
  );
}
