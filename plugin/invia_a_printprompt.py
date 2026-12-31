#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Invia a PrintPrompt (migliorie 60, voce 174)
============================================
Manda uno o più file STL o 3MF nella tua libreria di PrintPrompt ("I miei file"), con le misure lette dal file.
Da lì li mandi a stampare con un tocco, dal telefono o dal computer.

Serve Python 3.8 o più recente (python.org) e una chiave API con il permesso di scrivere:
app PrintPrompt → Profilo maker → API → Nuova chiave. La chiave si salva una volta sola in ~/.printprompt_key.

Uso
---
  python invia_a_printprompt.py pezzo.stl [altro.3mf …]
  python invia_a_printprompt.py --installa      (Windows: aggiunge "PrintPrompt" al menu Invia a)
  python invia_a_printprompt.py --chiave        (cambia la chiave salvata)

Dagli slicer (OrcaSlicer, PrusaSlicer, Bambu Studio, Cura): esporta il piatto come STL o 3MF
(File → Esporta) e poi tasto destro sul file → Invia a → PrintPrompt. Gli slicer non permettono
ai componenti esterni di prendere il modello prima dello slicing: per questo si passa dal file esportato.

Privacy: il file va solo nella tua libreria privata; nessun maker lo vede finché non apri una richiesta.
"""
import base64, json, os, stat, sys, urllib.error, urllib.request, webbrowser

KEY_FILE = os.path.join(os.path.expanduser("~"), ".printprompt_key")
MAX = 30 * 1024 * 1024


API_DI_SERIE = "https://xedohxavgzvzupabnawr.supabase.co/functions/v1/api/v1"


def indirizzo():
    """L'indirizzo dell'API si legge dal sito, così se un giorno cambia questo file continua a funzionare. Vale solo un indirizzo di PrintPrompt."""
    try:
        with urllib.request.urlopen(urllib.request.Request("https://printpromptapp.com/api/indirizzo.json", headers={"User-Agent": "PrintPrompt-Plugin/2"}), timeout=8) as r:
            u = str(json.loads(r.read(2000).decode("utf-8")).get("api", ""))
        if u.startswith(("https://xedohxavgzvzupabnawr.supabase.co/", "https://printpromptapp.com/", "https://api.printpromptapp.com/")):
            return u.rstrip("/")
    except Exception:
        pass
    return API_DI_SERIE


def read_key(ask=False):
    if not ask and os.environ.get("PRINTPROMPT_KEY"):
        return os.environ["PRINTPROMPT_KEY"].strip()
    if not ask and os.path.exists(KEY_FILE):
        with open(KEY_FILE, encoding="utf-8") as f:
            k = f.read().strip()
        if k:
            return k
    k = input("Incolla la chiave API di PrintPrompt (inizia con pp_live_): ").strip()
    if not k.startswith("pp_live_"):
        sys.exit("Chiave non valida: deve iniziare con pp_live_.")
    with open(KEY_FILE, "w", encoding="utf-8") as f:
        f.write(k)
    try:
        os.chmod(KEY_FILE, stat.S_IRUSR | stat.S_IWUSR)   # solo tu puoi leggerla
    except OSError:
        pass
    return k


def send(path, key, source="script"):
    name = os.path.basename(path)
    if not name.lower().endswith((".stl", ".3mf")):
        print(f"✗ {name}: vanno bene solo file STL o 3MF.")
        return False
    size = os.path.getsize(path)
    if size > MAX:
        print(f"✗ {name}: troppo grande ({size // 1048576} MB, massimo 30).")
        return False
    with open(path, "rb") as f:
        body = json.dumps({"file_name": name, "file_base64": base64.b64encode(f.read()).decode("ascii"), "source": source}).encode("utf-8")
    req = urllib.request.Request(indirizzo() + "/files", data=body, method="POST",
                                 headers={"Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "PrintPrompt-Invia/1"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            out = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode("utf-8")).get("error", {}).get("message", "")
        except Exception:
            msg = ""
        print(f"✗ {name}: {msg or 'errore ' + str(e.code)}")
        if e.code == 401:
            print("  La chiave non è valida o è stata revocata: rilancia con --chiave.")
        return False
    except Exception as e:
        print(f"✗ {name}: rete non raggiungibile ({e}).")
        return False
    m = out.get("measured")
    dims = f" · {m['size_mm'][0]} × {m['size_mm'][1]} × {m['size_mm'][2]} mm · {m['volume_cm3']} cm³" if m else ""
    print(f"✓ {name} è nei tuoi file{dims}")
    return out.get("open_url")


def install_sendto():
    if os.name != "nt":
        sys.exit("Il menu \"Invia a\" c'è solo su Windows. Su Mac e Linux usa il comando da terminale.")
    folder = os.path.join(os.environ.get("APPDATA", ""), "Microsoft", "Windows", "SendTo")
    bat = os.path.join(folder, "PrintPrompt.bat")
    with open(bat, "w", encoding="utf-8") as f:
        f.write(f'@echo off\r\n"{sys.executable}" "{os.path.abspath(__file__)}" %*\r\npause\r\n')
    print("Fatto: ora con il tasto destro su un file STL o 3MF trovi Invia a → PrintPrompt.")


def main(argv):
    if "--installa" in argv:
        install_sendto()
        read_key()
        return 0
    if "--chiave" in argv:
        read_key(ask=True)
        print("Chiave salvata.")
        return 0
    files = [a for a in argv if not a.startswith("--")]
    if not files:
        print(__doc__)
        return 1
    key = read_key()
    last = None
    for p in files:
        last = send(p, key) or last
    if last:
        webbrowser.open(last)
    return 0 if last else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
