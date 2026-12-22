# Áudio — Cold Cargo (`assets/audio/`)

## Pastas
- `weapons/` — Samples reais de armas (`.mp3` mono, 32 kHz, 64 kbps), carregados em `AudioBuffer` com variação de `playbackRate` (`±4%`) e fallback procedural caso falte algum arquivo:
  - `pistol.mp3`, `shotgun.mp3`, `smg.mp3`, `rifle.mp3`, `reload.mp3`, `empty.mp3`, `knife.mp3`, `bat.mp3`
- `sfx/` — Samples reais de zumbis, impacto e itens (`.mp3` mono, 32 kHz, 64 kbps):
  - `zombie_attack.mp3`, `zombie_hurt.mp3`, `zombie_death.mp3`, `zombie_growl.mp3`, `zombie_scream.mp3`, `zombie_crawler.mp3`, `bullet_hit.mp3`, `flashlight_click.mp3`, `ammo_pickup.mp3`
- `radio/` — 11 vozes `pt-BR` geradas via `edge-tts` e convertidas para `.mp3` mono leve (32 kHz, 48 kbps), com **404 silencioso**.

## Como adicionar ou substituir vozes de rádio
1. Coloque o arquivo em `assets/audio/radio/<id>.ogg` ou `assets/audio/radio/<id>.mp3` (preferencialmente mono, 24–32 kHz, 48–64 kbps).
2. Registre a entrada no arquivo `assets/audio/radio/manifest.json`:
   ```json
   {
     "voices": {
       "intro_1": "intro_1.mp3",
       "intro_2": "intro_2.mp3"
     }
   }
   ```
3. Para falas de rádio (`radioEffect: true`), `audio.playRadioDialogue(id)` aplica automaticamente filtro passa-alta (`340 Hz`), passa-baixa (`2900 Hz`), distorção leve de rádio, estática discreta ao fundo e *squelch* no início e no fim. Para falas internas do protagonista (`radioEffect: false`), toca a voz direta respeitando Master/SFX/Mute.

## IDs e falas disponíveis (v17.7 — expressividade + EQ ffmpeg)

| ID | Voz | Rate / Pitch | Modo | Texto |
|---|---|---|---|---|
| `intro_1` | `pt-BR-FranciscaNeural` | `-8%` / `+2Hz` | Rádio | Alô?... Tem alguém aí na escuta?... Aqui é o Meridian quatro... responde, por favor... |
| `intro_2` | `pt-BR-FranciscaNeural` | `+4%` / `+5Hz` | Rádio | Escuta... não faz barulho! A energia caiu de vez... e a tempestade tá piorando lá fora. |
| `intro_3` | `pt-BR-FranciscaNeural` | `+2%` / `-2Hz` | Rádio | Alguma coisa acordou nos alojamentos... perto dos tanques criogênicos. Eu ouvi eles andando no corredor... |
| `intro_4` | `pt-BR-FranciscaNeural` | `+7%` / `+4Hz` | Rádio | Se você ainda tá vivo... acha o cartão no porão e religa o gerador! É nossa única chance... |
| `distress_call` | `pt-BR-FranciscaNeural` | `+10%` / `+6Hz` | Rádio | Atenção! Helicóptero de resgate a caminho da proa! Aguenta firme... derruba aquela aberração na carga! |
| `heli_clear` | `pt-BR-FranciscaNeural` | `+12%` / `+5Hz` | Rádio | Área limpa! Tô vendo a popa... corre pra balsa de extração, agora! |
| `system_offline` | `pt-BR-FranciscaNeural` | `-10%` / `-8Hz` | Rádio | Alerta do sistema. Contenção do porão... offline. Protocolo de limpeza... pendente. |
| `enter_b` | `pt-BR-AntonioNeural` | `-7%` / `-5Hz` | Direta | Alojamentos vazios... que silêncio pesado. |
| `enter_c` | `pt-BR-AntonioNeural` | `-3%` / `-3Hz` | Direta | O gerador tá bem aqui... preciso religar essa energia. |
| `enter_d` | `pt-BR-AntonioNeural` | `-8%` / `-6Hz` | Direta | Porão congelando... espera. Alguma coisa se mexeu lá atrás. |
| `low_ammo` | `pt-BR-AntonioNeural` | `+6%` / `-2Hz` | Direta | Droga... tô quase sem munição. |

Pós-processamento aplicado via `ffmpeg` (mono, 32 kHz, 48 kbps):
- **Rádio:** `highpass=240`, `lowpass=3400`, EQ de presença `1200 Hz (+2.5 dB)`, atenuação metálica `3000 Hz (-3 dB)`, compressão leve (`3:1`) e limiter (`0.9`).
- **Direta:** `highpass=95`, `lowpass=7800`, calor `220 Hz (+2 dB)`, suavização de sibilância `4800 Hz (-2.5 dB)`, compressão leve (`2.5:1`) e limiter (`0.92`).
