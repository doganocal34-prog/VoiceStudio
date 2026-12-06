# SesKlon Stüdyo — VoiceStudio Tabanlı Ses Klonlama Web Uygulaması

**SesKlon Stüdyo**, VoiceStudio'nun sıfır-örnekli (*zero-shot*) ses klonlama, 646 dilde metinden sese (*TTS*), sesten sese dönüştürme (*Voice Changer*) ve **AudioSeal** yapay zekâ filigran doğrulama yeteneklerini Türkçe stüdyo arayüzünde sunan bağımsız bir web uygulamasıdır.

## Özellikler

1. **Yeni Ses Klonla (`/profiles` + `/attestation` + `/consent`)**
   - Ses dosyası sürükle-bırak (`.wav`, `.mp3`, `.m4a`, `.flac`, `.ogg`, `.webm`) veya tarayıcı mikrofonundan canlı frekans ölçerli kayıt.
   - Gerçek zamanlı **Referans Ses Kalite Puanı** (süre, RMS dB, sessizlik yüzdesi, kırpılma kontrolü ve temel vokal perdesi tahmini).
   - Zorunlu **Konuşmacı İzin & Onay Doğrulaması** (`own_voice` / `speaker_permission`) ve isteğe bağlı sesli onay kaydı (`verified_own_voice`).
2. **Metinden Sese Klonlama (`/generate` & `/v1/audio/speech`)**
   - Kayıtlı klon profilleriyle veya tek seferlik anlık referans sesle 646 dilde konuşma sentezi.
   - Hız (`speed`), ses benzerliği (`guidance_scale`), stüdyo efekti (`broadcast`, `studio`, `warm`, `raw`), gürültü azaltma (`denoise`), WAV bit derinliği (`16`/`24`/`32`) ve duygu yönlendirmesi.
   - **A/B Dalga Formu Oynatıcısı**: Üretilen klon ses ile orijinal referans sesi tek tıkla yan yana karşılaştırma ve WAV indirme.
3. **Sesten Sese Dönüştürücü (`POST /convert`)**
   - Kendi konuşmanızı kaydedip hedef kişinin ses rengine dönüştürme (`keep_delivery` tonlama koruma ve `match_duration` süre eşitleme seçenekleriyle).
4. **Kütüphane, AudioSeal Filigran Doğrulama & API Entegrasyonu**
   - Profil kilitleme (`/lock`), silme, üretim geçmişi, görünmez sentetik ses filigranı kontrolü (`/watermark/detect`) ve seçili profil için hazır `Python`, `OpenAI SDK` ve `cURL` kod üretici.
5. **Hibrit Çalışma Modu (Canlı VoiceStudio API + Etkileşimli Tarayıcı Demo Modu)**
   - Yerel veya uzak VoiceStudio sunucusu (`:3900`) açıkken doğrudan gerçek motoru kullanır; sunucu kapalıyken Web Audio DSP tabanlı etkileşimli demo motoru otomatik devreye girer.

## Hızlı Başlangıç

```bash
cd examples/voice-clone-studio
npm install
npm run dev
```

Gerçek GPU/CPU ses klonlama motorunu da bağlamak için ayrı bir terminalde VoiceStudio arka ucunu başlatın:

```bash
# Depo kök dizininden:
uv run uvicorn backend.main:app --port 3900

# Veya Docker ile:
docker run -p 3900:3900 ghcr.io/debpalash/voicestudio:stable
```

Uygulama içindeki sağ üst bağlantı rozetine tıklayarak sunucu durumunu test edebilir, gerekirse `OMNIVOICE_API_KEY` veya 6 haneli paylaşım PIN'ini girebilirsiniz.
