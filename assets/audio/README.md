# Áudio — Cold Cargo (`assets/audio/`)

## Pastas
- `weapons/` — Samples reais de armas (`.mp3` mono, 32 kHz, 64 kbps), carregados em `AudioBuffer` com variação de `playbackRate` (`±4%`) e fallback procedural caso falte algum arquivo:
  - `pistol.mp3`, `shotgun.mp3`, `smg.mp3`, `rifle.mp3`, `reload.mp3`, `empty.mp3`, `knife.mp3`, `bat.mp3`
- `sfx/` — Samples reais de zumbis, impacto e itens (`.mp3` mono, 32 kHz, 64 kbps):
  - `zombie_attack.mp3`, `zombie_hurt.mp3`, `zombie_death.mp3`, `zombie_growl.mp3`, `zombie_scream.mp3`, `zombie_crawler.mp3`, `bullet_hit.mp3`, `flashlight_click.mp3`, `ammo_pickup.mp3`
- `radio/` — Vozes de rádio/transmissão (opcional, **404 silencioso**).

## Como adicionar vozes de rádio
1. Coloque o arquivo em `assets/audio/radio/<id>.ogg` ou `assets/audio/radio/<id>.mp3` (preferencialmente mono, 24–32 kHz, 48–64 kbps).
2. Registre a entrada no arquivo `assets/audio/radio/manifest.json`:
   ```json
   {
     "voices": {
       "intro_1": "intro_1.ogg",
       "intro_2": "intro_2.ogg"
     }
   }
   ```
3. O sistema `audio.playRadioDialogue(id)` aplica automaticamente filtro passa-alta (`340 Hz`), passa-baixa (`2900 Hz`), distorção leve de rádio, estática discreta ao fundo e *squelch* no início e no fim da fala.

## IDs e falas disponíveis

| ID | Contexto | Texto |
|---|---|---|
| `intro_1` | Introdução (início no bote) | Rádio: ...alô? Alguém na escuta no M/V Meridian-4?... |
| `intro_2` | Introdução | Rádio: ...não faça barulho... a energia caiu e a tempestade piorou... |
| `intro_3` | Introdução | Rádio: ...algo acordou nos alojamentos perto dos tanques criogênicos... |
| `intro_4` | Introdução | Rádio: ...se estiver vivo, pegue o cartão no porão e religue o gerador... |
| `distress_call` | Ponte — acionar socorro | HELICÓPTERO A CAMINHO DA PROA — Derrote a Aberração da Carga! |
| `heli_clear` | Boss derrotado | Voz do piloto: Área limpa! Corra para a balsa/extração agora! |
| `enter_b` | Entrar no Setor B (Alojamentos) | "Alojamentos vazios... que silêncio pesado." |
| `enter_c` | Entrar no Setor C (Máquinas) | "O gerador está aqui. Preciso religar a energia." |
| `enter_d` | Entrar no Setor D (Porão) | "Porão congelando... algo se mexeu lá atrás." |
| `low_ammo` | Munição baixa (`<= 3` sem reserva) | "Droga... quase sem munição." |
