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

## IDs e falas disponíveis

| ID | Voz | Modo | Texto |
|---|---|---|---|
| `intro_1` | `pt-BR-FranciscaNeural` (`-5%`) | Rádio | Rádio: ...alô? Alguém na escuta no M/V Meridian-4?... |
| `intro_2` | `pt-BR-FranciscaNeural` (`-5%`) | Rádio | Rádio: ...não faça barulho... a energia caiu e a tempestade piorou... |
| `intro_3` | `pt-BR-FranciscaNeural` (`-5%`) | Rádio | Rádio: ...algo acordou nos alojamentos perto dos tanques criogênicos... |
| `intro_4` | `pt-BR-FranciscaNeural` (`-5%`) | Rádio | Rádio: ...se estiver vivo, pegue o cartão no porão e religue o gerador... |
| `distress_call` | `pt-BR-FranciscaNeural` (`+0%`) | Rádio | HELICÓPTERO A CAMINHO DA PROA — Derrote a Aberração da Carga! |
| `heli_clear` | `pt-BR-FranciscaNeural` (`+5%`) | Rádio | Voz do piloto: Área limpa! Corra para a balsa/extração agora! |
| `system_offline` | `pt-BR-FranciscaNeural` (`-5%`) | Rádio | SISTEMA: Contenção do Porão OFFLINE. Protocolo de limpeza pendente. |
| `enter_b` | `pt-BR-AntonioNeural` (`-2%`) | Direta | "Alojamentos vazios... que silêncio pesado." |
| `enter_c` | `pt-BR-AntonioNeural` (`-2%`) | Direta | "O gerador está aqui. Preciso religar a energia." |
| `enter_d` | `pt-BR-AntonioNeural` (`-2%`) | Direta | "Porão congelando... algo se mexeu lá atrás." |
| `low_ammo` | `pt-BR-AntonioNeural` (`-2%`) | Direta | "Droga... quase sem munição." |
