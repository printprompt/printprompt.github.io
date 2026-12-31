# -*- coding: utf-8 -*-
"""
PrintPrompt per Blender (migliorie 60, voce 175)
================================================
File → Esporta → "Invia a PrintPrompt": manda gli oggetti selezionati (o tutta la scena) nella tua libreria
di PrintPrompt come STL, con le misure. Da lì li mandi a stampare con un tocco.

Installazione: Modifica → Preferenze → Componenti aggiuntivi → Installa da disco → scegli questo file → attivalo.
Nelle preferenze del componente incolla la chiave API (app PrintPrompt → Profilo maker → API → Nuova chiave,
con il permesso di scrivere). La chiave si salva in ~/.printprompt_key, la stessa usata da invia_a_printprompt.py.

Le misure: Blender lavora in metri, gli slicer in millimetri. L'esportazione usa la scala della scena
(Proprietà scena → Unità): con "Scala unità" 0,001 e lunghezza in millimetri il pezzo arriva con le misure giuste.
"""
bl_info = {
    "name": "Invia a PrintPrompt",
    "author": "PrintPrompt",
    "version": (1, 0, 0),
    "blender": (3, 6, 0),
    "location": "File → Esporta → Invia a PrintPrompt",
    "description": "Manda il modello nella tua libreria di PrintPrompt per farlo stampare da un maker vicino",
    "category": "Import-Export",
}

import base64, json, os, stat, tempfile, urllib.error, urllib.request, webbrowser
import bpy

KEY_FILE = os.path.join(os.path.expanduser("~"), ".printprompt_key")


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


def load_key():
    try:
        with open(KEY_FILE, encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return ""


def save_key(self, _context):
    k = (self.api_key or "").strip()
    if not k:
        return
    with open(KEY_FILE, "w", encoding="utf-8") as f:
        f.write(k)
    try:
        os.chmod(KEY_FILE, stat.S_IRUSR | stat.S_IWUSR)
    except OSError:
        pass


class PP_Prefs(bpy.types.AddonPreferences):
    bl_idname = __name__
    api_key: bpy.props.StringProperty(name="Chiave API", subtype="PASSWORD", update=save_key,
                                      description="Inizia con pp_live_. Si crea nell'app: Profilo maker → API")

    def draw(self, _context):
        self.layout.prop(self, "api_key")
        self.layout.label(text="La chiave si salva in ~/.printprompt_key (solo per il tuo utente).")


def export_stl(path, selected):
    # Blender 4.2+ ha il nuovo esportatore; le versioni prima quello vecchio
    if hasattr(bpy.ops.wm, "stl_export"):
        bpy.ops.wm.stl_export(filepath=path, export_selected_objects=selected, apply_modifiers=True)
    else:
        bpy.ops.export_mesh.stl(filepath=path, use_selection=selected, use_mesh_modifiers=True)


class PP_OT_send(bpy.types.Operator):
    bl_idname = "printprompt.send"
    bl_label = "Invia a PrintPrompt"
    bl_description = "Manda gli oggetti selezionati (o tutta la scena) nella tua libreria di PrintPrompt"

    def execute(self, context):
        key = load_key()
        if not key.startswith("pp_live_"):
            self.report({"ERROR"}, "Prima incolla la chiave API nelle preferenze del componente PrintPrompt.")
            return {"CANCELLED"}
        selected = any(o.type == "MESH" for o in context.selected_objects)
        base = bpy.path.display_name_from_filepath(bpy.data.filepath) or "modello"
        if selected and context.active_object:
            base = context.active_object.name
        name = "".join(c if c.isalnum() or c in " ._-()" else "_" for c in base)[:100] + ".stl"
        path = os.path.join(tempfile.gettempdir(), name)
        try:
            export_stl(path, selected)
            with open(path, "rb") as f:
                data = f.read()
        except Exception as e:   # noqa: BLE001
            self.report({"ERROR"}, f"Esportazione non riuscita: {e}")
            return {"CANCELLED"}
        try:
            os.remove(path)
        except OSError:
            pass
        if len(data) > 30 * 1024 * 1024:
            self.report({"ERROR"}, "Il file è più grande di 30 MB: semplifica la mesh (modificatore Decima).")
            return {"CANCELLED"}
        body = json.dumps({"file_name": name, "file_base64": base64.b64encode(data).decode("ascii"), "source": "blender"}).encode("utf-8")
        req = urllib.request.Request(indirizzo() + "/files", data=body, method="POST",
                                     headers={"Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "PrintPrompt-Blender/1"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                out = json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            try:
                msg = json.loads(e.read().decode("utf-8")).get("error", {}).get("message", "")
            except Exception:   # noqa: BLE001
                msg = ""
            self.report({"ERROR"}, msg or f"Errore {e.code}")
            return {"CANCELLED"}
        except Exception as e:   # noqa: BLE001
            self.report({"ERROR"}, f"Rete non raggiungibile: {e}")
            return {"CANCELLED"}
        m = out.get("measured") or {}
        dims = " × ".join(str(v) for v in m.get("size_mm", []))
        self.report({"INFO"}, f"{name} è nei tuoi file di PrintPrompt" + (f" ({dims} mm)" if dims else ""))
        if out.get("open_url"):
            webbrowser.open(out["open_url"])
        return {"FINISHED"}


def menu(self, _context):
    self.layout.operator(PP_OT_send.bl_idname, text="Invia a PrintPrompt (.stl)")


def register():
    bpy.utils.register_class(PP_Prefs)
    bpy.utils.register_class(PP_OT_send)
    bpy.types.TOPBAR_MT_file_export.append(menu)
    prefs = bpy.context.preferences.addons.get(__name__)
    if prefs and not prefs.preferences.api_key:
        k = load_key()
        if k:
            prefs.preferences.api_key = k


def unregister():
    bpy.types.TOPBAR_MT_file_export.remove(menu)
    bpy.utils.unregister_class(PP_OT_send)
    bpy.utils.unregister_class(PP_Prefs)
