import { Instagram, Youtube } from "lucide-react";
import { SiTiktok } from "react-icons/si";
import { Link } from "wouter";
import { useLocale } from "@/lib/locale";
import type { ShopSettings } from "@/lib/store";
import "./series-homepage.css";

const images = "/assets/homepage-series";

export default function SeriesHomepage({ siteLinks }: { siteLinks: ShopSettings["siteLinks"] }) {
  const { locale } = useLocale();
  const tr = locale === "tr";
  const socials = [
    { label: "Instagram", url: siteLinks.instagramUrl, Icon: Instagram },
    { label: "TikTok", url: siteLinks.tiktokUrl, Icon: SiTiktok },
    { label: "YouTube", url: siteLinks.youtubeUrl, Icon: Youtube },
  ];

  return (
    <div className="series-homepage">
      <div className="series-homepage__inner">
        <section aria-labelledby="series-homepage-title">
          <h1 id="series-homepage-title">{tr ? "21 Küçük Resim" : "21 little Paintings"}</h1>
          <p className="series-homepage__description">
            {tr
              ? "Bu seri, resim yapma korkumu ve mükemmeliyetçiliğimi aşmama, yağlı pastelleri elime alıp o anda içimden geleni resmetmeme yardımcı oldu. Serinin odağında dokular, kusurlara açıklık ve cesur, sıcak renkler var."
              : "This series was to help me overcome my fear of painting and perfectionism and just pick up the oil pastels and paint what I feel like in that moment. The focus of this series is on textures, imperfectionism and bold warm colors."}
          </p>
          <div className="series-homepage__artwork">
            <img src={`${images}/framed-cat.jpg`} width={1440} height={1440} fetchPriority="high"
              alt={tr ? "Bir iç mekânda çerçevelenmiş kedi resmi" : "Framed cat painting beneath a picture light"} />
            <img src={`${images}/cat-detail.jpg`} width={633} height={454} decoding="async"
              alt={tr ? "Kedi resminin yağlı pastel dokularından bir detay" : "Close-up of the cat painting’s oil pastel textures"} />
          </div>
          <div className="series-homepage__cta">
            <Link href="/shop?category=prints">{tr ? "Seriyi incele" : "View series"}</Link>
          </div>
        </section>

        <section className="series-homepage__artist" aria-labelledby="series-homepage-artist">
          <div>
            <h2 id="series-homepage-artist">{tr ? "Sanatçı Hakkında" : "About Artist"}</h2>
            <p>
              {tr
                ? "Aeda, zengin dokulara ve cesur renklere ilgi duyan bir yağlı pastel sanatçısı. Kusurları kucaklıyor ve onların bizi insan yapan şeyin özünde olduğuna inanıyor."
                : "Aeda is an oil pastel artist drawn to rich textures and bold colors. She embraces imperfection, believing it’s at the heart of what makes us human."}
            </p>
            <div className="series-homepage__social">
              {socials.filter(({ url }) => Boolean(url)).map(({ label, url, Icon }) => (
                <a key={label} href={url} target="_blank" rel="noopener noreferrer" aria-label={label}>
                  <Icon aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
          <img src={`${images}/aeda-portrait.jpg`} width={1170} height={1401} loading="lazy" decoding="async"
            alt={tr ? "Aeda açık havada resim yaparken" : "Aeda painting outdoors at dusk"} />
        </section>
      </div>
    </div>
  );
}
