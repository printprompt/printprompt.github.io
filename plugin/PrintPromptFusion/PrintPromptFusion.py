# -*- coding: utf-8 -*-
"""
PrintPrompt per Fusion (migliorie 60, voce 175)
================================================
Un pulsante "Invia a PrintPrompt" nella scheda Utilità → Componenti aggiuntivi: manda il corpo selezionato
(o tutto il progetto) nella tua libreria di PrintPrompt come STL, con le misure.

Installazione: scompatta la cartella PrintPromptFusion, poi in Fusion Utilità → Componenti aggiuntivi →
Script e componenti aggiuntivi → scheda Componenti aggiuntivi → "+" → scegli la cartella → Esegui.
La prima volta chiede la chiave API (app PrintPrompt → Profilo maker → API → Nuova chiave, con permesso di scrivere);
la salva in ~/.printprompt_key, la stessa usata dagli altri strumenti di PrintPrompt.
"""
import base64, json, os, stat, tempfile, traceback, urllib.error, urllib.request, webbrowser

import adsk.core
import adsk.fusion

KEY_FILE = os.path.join(os.path.expanduser("~"), ".printprompt_key")
CMD_ID = "PrintPromptSend"
PANEL_ID = "SolidScriptsAddinsPanel"
handlers = []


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


def _key(ui):
    try:
        with open(KEY_FILE, encoding="utf-8") as f:
            k = f.read().strip()
        if k.startswith("pp_live_"):
            return k
    except OSError:
        pass
    res = ui.inputBox("Incolla la chiave API di PrintPrompt (inizia con pp_live_).\nSi crea nell'app: Profilo maker → API.", "PrintPrompt", "")
    value, cancelled = (res[0], res[1]) if isinstance(res, (list, tuple)) else (res, False)
    k = (value or "").strip()
    if cancelled or not k.startswith("pp_live_"):
        return ""
    with open(KEY_FILE, "w", encoding="utf-8") as f:
        f.write(k)
    try:
        os.chmod(KEY_FILE, stat.S_IRUSR | stat.S_IWUSR)
    except OSError:
        pass
    return k


def _send(app, ui):
    design = adsk.fusion.Design.cast(app.activeProduct)
    if not design:
        ui.messageBox("Apri un progetto nello spazio di lavoro Progettazione.", "PrintPrompt")
        return
    key = _key(ui)
    if not key:
        return
    sel = ui.activeSelections
    target = design.rootComponent
    if sel.count and (adsk.fusion.BRepBody.cast(sel.item(0).entity) or adsk.fusion.Occurrence.cast(sel.item(0).entity)):
        target = sel.item(0).entity
    raw = getattr(target, "name", "") or app.activeDocument.name or "modello"
    name = "".join(c if c.isalnum() or c in " ._-()" else "_" for c in raw)[:100] + ".stl"
    path = os.path.join(tempfile.gettempdir(), name)
    em = design.exportManager
    opts = em.createSTLExportOptions(target, path)
    opts.meshRefinement = adsk.fusion.MeshRefinementSettings.MeshRefinementMedium
    opts.isBinaryFormat = True
    em.execute(opts)
    with open(path, "rb") as f:
        data = f.read()
    try:
        os.remove(path)
    except OSError:
        pass
    if len(data) > 30 * 1024 * 1024:
        ui.messageBox("Il file supera i 30 MB: riduci la qualità della mesh.", "PrintPrompt")
        return
    body = json.dumps({"file_name": name, "file_base64": base64.b64encode(data).decode("ascii"), "source": "fusion"}).encode("utf-8")
    req = urllib.request.Request(indirizzo() + "/files", data=body, method="POST",
                                 headers={"Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "PrintPrompt-Fusion/1"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            out = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode("utf-8")).get("error", {}).get("message", "")
        except Exception:   # noqa: BLE001
            msg = ""
        if e.code == 401:
            try:
                os.remove(KEY_FILE)
            except OSError:
                pass
            msg = "La chiave non è valida o è stata revocata: al prossimo invio te la richiedo."
        ui.messageBox(msg or "Errore %d" % e.code, "PrintPrompt")
        return
    m = out.get("measured") or {}
    dims = " × ".join(str(v) for v in m.get("size_mm", []))
    ui.messageBox("%s è nei tuoi file di PrintPrompt%s." % (name, " (%s mm)" % dims if dims else ""), "PrintPrompt")
    if out.get("open_url"):
        webbrowser.open(out["open_url"])


class _Exec(adsk.core.CommandEventHandler):
    def notify(self, args):
        app = adsk.core.Application.get()
        try:
            _send(app, app.userInterface)
        except Exception:   # noqa: BLE001
            app.userInterface.messageBox("Invio non riuscito:\n" + traceback.format_exc(), "PrintPrompt")


class _Created(adsk.core.CommandCreatedEventHandler):
    def notify(self, args):
        h = _Exec()
        args.command.execute.add(h)
        handlers.append(h)


def run(_context):
    ui = adsk.core.Application.get().userInterface
    cmd = ui.commandDefinitions.itemById(CMD_ID) or ui.commandDefinitions.addButtonDefinition(
        CMD_ID, "Invia a PrintPrompt", "Manda il corpo selezionato (o tutto il progetto) nella tua libreria di PrintPrompt")
    h = _Created()
    cmd.commandCreated.add(h)
    handlers.append(h)
    panel = ui.allToolbarPanels.itemById(PANEL_ID)
    if panel and not panel.controls.itemById(CMD_ID):
        panel.controls.addCommand(cmd)


def stop(_context):
    ui = adsk.core.Application.get().userInterface
    panel = ui.allToolbarPanels.itemById(PANEL_ID)
    ctrl = panel.controls.itemById(CMD_ID) if panel else None
    if ctrl:
        ctrl.deleteMe()
    cmd = ui.commandDefinitions.itemById(CMD_ID)
    if cmd:
        cmd.deleteMe()
