"""Erzeugt assets/voice/*.mp3 mit der Piper-Stimme Paola über sherpa-onnx.

pip install "sherpa-onnx<2" numpy; ffmpeg nötig. Aufruf: make-voice.py <Modellordner>
Der Modellordner enthält vits-piper-it_IT-paola-medium
(https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models).
Die Texte sind Lautschrift für eine italienische Stimme, nicht die Rechtschreibung.
"""
import json, os, subprocess, sys
import numpy as np, sherpa_onnx

SAY = """l'Itàlia|a piccerèlla|a iàtta|o puòrco|a màno|chélla ca guàrda ntèrra|o vasètto|a marònna|a figliàta|e fasùle
e surecìlle|o surdàto|sant'Antònio|o mbriàco|o guaglióne|o cùlo|a disgràzia|o sànghe|a resàta|a fèsta
a fémmena annùra|o pàzzo|o scémo|e guàrdie|Natàle|Nanninèlla|o càntero|e zìzze|o pàte d'e criatùre|e pàlle d'o tenènte
o padróne e càsa|o capitóne|l'ànne e Crìsto|a càpa|l'aucellùzzo|e castagnèlle|o mònaco|e mazzàte|a fùna ngànna|a papòscia
o curtièllo|o cafè|ónna perèta fòre o barcóne|e cancèlle|o vìno buòno|e denàre|o muòrto|o muòrto che pàrla|o pièzzo e càrne|o pàne
o ciardìno|a màmma|o vièkkio|o cappièllo|a mùseca|a carùta|o scartellàto|o paccòtto|e pìle|o laménto
o cacciatóre|o muòrto accìso|a spòsa|a sciammèria|o kiànto|e dòie zetèlle|o tòtaro int'a chitàrra|a zùppa còtta|sótt'e ncòppa|o palàzzo
l'òmmo e mèrda|a meravìglia|o spitàle|a ròtta|pulecenèlla|a funtàna|e riavulìlle|a bèlla figliòla|o mariuòlo|a vócca
e sciùre|a tàvula mbandìta|o maletièmpo|a chièsa|l'àneme o priatòrio|a putèca|e perùcchie|e casecavàlle|a vècchia|a paùra""".replace("\n", "|").split("|")
SAY[52], SAY[64] = "o vièchio", "o chiànto"
assert len(SAY) == 90
CALLS = {"ambo": "Ambo!", "terno": "Terno!", "quaterna": "Quaterna!", "cinquina": "Cinquina!", "tombola": "Tombola!", "tombolino": "Tombolino!",
         "start": "Signore e signori, si comincia!", "fail": "Eh no! Hai chiamato a vuoto!", "turn": "Tocca a te!"}
PHRASES = ["Mannàggia!", "Me ne manca uno!", "Marònna mia!", "Imbroglióne!", "Iàmme ià!", "Statte zitto!"]

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "voice")

def model(folder):
    d = os.path.join(sys.argv[1], folder)
    onnx = next(f for f in os.listdir(d) if f.endswith(".onnx"))
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=f"{d}/{onnx}", tokens=f"{d}/tokens.txt", data_dir=f"{d}/espeak-ng-data"), num_threads=4)))

def speak(tts, text, speed):
    a = tts.generate(text, sid=0, speed=speed)
    x = np.array(a.samples, dtype=np.float32)
    loud = np.flatnonzero(np.abs(x) > 0.004)
    x = x[max(loud[0] - 300, 0):loud[-1] + 1500]
    x *= 0.9 / np.abs(x).max()
    fade = np.linspace(1, 0, 1200, dtype=np.float32)
    x[-1200:] *= fade
    return x, a.sample_rate

def save(name, x, rate):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "-", "-b:a", "56k", f"{root}/{name}.mp3"],
                   input=x.tobytes(), check=True)

os.makedirs(root, exist_ok=True)
paola = model("vits-piper-it_IT-paola-medium")
offsets = [0]  # ms bis zum Begriff, damit das Bild genau dann aufdeckt
for n, term in enumerate(SAY, 1):
    a, rate = speak(paola, f"Numero {n}!", 0.95)
    b, _ = speak(paola, f"{term}!", 0.85)
    gap = np.zeros(int(rate * 0.32), dtype=np.float32)
    save(n, np.concatenate([a, gap, b]), rate)
    offsets.append(round((len(a) + len(gap)) / rate * 1000))
for name, text in CALLS.items():
    save(name, *speak(paola, text, 0.78))
for i, text in enumerate(PHRASES):
    save(f"f{i}", *speak(paola, text, 0.76))
with open(os.path.join(root, "offsets.json"), "w") as f:
    json.dump(offsets, f)
