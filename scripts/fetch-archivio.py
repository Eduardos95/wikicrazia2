#!/usr/bin/env python3
"""Costruisce l'archivio dati di Wikicrazia.

1. Scarica da Eurostat (API di diffusione, dati ufficiali) gli indicatori elencati in INDICATORI.
2. Calcola gli indicatori derivati e aggiunge quelli tratti da documenti (NATO).
3. Unisce i dossier scritti a mano in scripts/dossier.json, sostituendo i segnaposto {id:IT}, {id:UE},
   {id:anno}, {id:IT@2019} con i valori scaricati: i testi non possono quindi contraddire i dati.
4. Scrive src/data/archivio.json (usato dal server) e public/dati/archivio.json (usato dall'app).

Uso:  python3 -I scripts/fetch-archivio.py
"""
import json, re, sys, urllib.parse, urllib.request, urllib.error, datetime, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
API = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
DESDE = 2015
GEO = ["IT", "EU27_2020"]

def E(id, titolo, unita, dataset, filtri, dec=1, nota=""):
    return dict(id=id, titolo=titolo, unita=unita, dataset=dataset, filtri=filtri, dec=dec, nota=nota)

INDICATORI = [
 E("arope", "Persone a rischio di povertà o esclusione sociale", "% della popolazione", "ilc_peps01n", dict(unit="PC", age="TOTAL", sex="T")),
 E("rischio_poverta", "Tasso di rischio di povertà (soglia: 60% del reddito mediano)", "% della popolazione", "ilc_li02", dict(statinfo="MED_EI", unit="PC", rskpovth="B_60", sex="T", age="TOTAL")),
 E("casa_sovraccarico", "Persone che spendono oltre il 40% del reddito disponibile per la casa", "% della popolazione", "ilc_lvho07a", dict(unit="PC", rskpovth="TOTAL", sex="T", age="TOTAL")),
 E("casa_sovraccarico_poveri", "Come sopra, solo persone sotto la soglia di rischio di povertà", "% della popolazione povera", "ilc_lvho07a", dict(unit="PC", rskpovth="B_60", sex="T", age="TOTAL")),
 E("proprietari", "Persone che vivono in una casa di proprietà", "% della popolazione", "ilc_lvho02", dict(unit="PC", rskpovth="TOTAL", hhcomp="TOTAL", tenure="OWN")),
 E("prezzi_case", "Indice dei prezzi delle abitazioni (2015 = 100)", "indice", "prc_hpi_a", dict(purchase="TOTAL", unit="I15_A_AVG"), nota="Prezzi di compravendita, media annua."),
 E("affitti", "Indice dei prezzi degli affitti effettivi (2015 = 100)", "indice", "prc_hicp_aind", dict(coicop="CP041", unit="INX_A_AVG"), nota="Componente 'affitti effettivi' dell'indice armonizzato dei prezzi al consumo."),
 E("occupazione", "Tasso di occupazione 20-64 anni", "% della popolazione 20-64", "lfsi_emp_a", dict(indic_em="EMP_LFS", unit="PC_POP", age="Y20-64", sex="T")),
 E("disoccupazione", "Tasso di disoccupazione 15-74 anni", "% delle forze di lavoro", "une_rt_a", dict(unit="PC_ACT", age="Y15-74", sex="T")),
 E("disoccupazione_giovani", "Tasso di disoccupazione 15-24 anni", "% delle forze di lavoro 15-24", "une_rt_a", dict(unit="PC_ACT", age="Y15-24", sex="T")),
 E("neet", "Giovani 15-29 anni né occupati né in istruzione o formazione (NEET)", "% dei 15-29 anni", "edat_lfse_20", dict(sex="T", age="Y15-29", training="NO_FE_NO_NFE", wstatus="NEMP", unit="PC")),
 E("abbandono", "Abbandono precoce di istruzione e formazione (18-24 anni)", "% dei 18-24 anni", "edat_lfse_14", dict(sex="T", age="Y18-24", wstatus="POP", unit="PC")),
 E("laureati", "Laureati (o titolo terziario) tra i 25-34 anni", "% dei 25-34 anni", "edat_lfse_03", dict(sex="T", age="Y25-34", isced11="ED5-8", unit="PC")),
 E("salario_netto_pps", "Salario netto annuo, lavoratore single con salario medio, a parità di potere d'acquisto", "euro PPS", "earn_nt_net", dict(currency="PPS", estruct="NET", ecase="P1_NCH_AW100"), 0, "Caso tipo: persona sola, senza figli, con il salario medio. Non descrive i lavoratori con salari più bassi."),
 E("salario_netto_eur", "Salario netto annuo, lavoratore single con salario medio, in euro correnti", "euro", "earn_nt_net", dict(currency="EUR", estruct="NET", ecase="P1_NCH_AW100"), 0, "Non corretto per le differenze di prezzi tra paesi."),
 E("debito", "Debito pubblico lordo", "% del PIL", "gov_10dd_edpt1", dict(sector="S13", na_item="GD", unit="PC_GDP")),
 E("deficit", "Saldo di bilancio delle amministrazioni pubbliche (negativo = deficit)", "% del PIL", "gov_10dd_edpt1", dict(sector="S13", na_item="B9", unit="PC_GDP")),
 E("interessi", "Spesa per interessi sul debito pubblico", "% del PIL", "gov_10dd_edpt1", dict(sector="S13", na_item="D41PAY", unit="PC_GDP")),
 E("spesa_sanita", "Spesa pubblica per la sanità (funzione COFOG 'salute')", "% del PIL", "gov_10a_exp", dict(sector="S13", na_item="TE", cofog99="GF07", unit="PC_GDP")),
 E("spesa_sanita_famiglie", "Quota della spesa sanitaria pagata direttamente dalle famiglie", "% della spesa sanitaria totale", "hlth_sha11_hf", dict(icha11_hf="HF3", unit="PC_CHE"), 1, "Include ticket e spese private non rimborsate."),
 E("spesa_istruzione", "Spesa pubblica per l'istruzione (funzione COFOG 'istruzione')", "% del PIL", "gov_10a_exp", dict(sector="S13", na_item="TE", cofog99="GF09", unit="PC_GDP")),
 E("spesa_vecchiaia", "Spesa pubblica per la vecchiaia (pensioni e servizi, funzione COFOG)", "% del PIL", "gov_10a_exp", dict(sector="S13", na_item="TE", cofog99="GF1002", unit="PC_GDP")),
 E("spesa_difesa", "Spesa pubblica per la difesa (funzione COFOG 'difesa')", "% del PIL", "gov_10a_exp", dict(sector="S13", na_item="TE", cofog99="GF02", unit="PC_GDP"), 1, "Definizione statistica Eurostat: più stretta di quella NATO."),
 E("rinnovabili", "Quota di energia da fonti rinnovabili nei consumi finali lordi", "% dei consumi", "nrg_ind_ren", dict(nrg_bal="REN", unit="PC")),
 E("fertilita", "Numero medio di figli per donna", "figli per donna", "demo_find", dict(indic_de="TOTFERRT"), 2),
 E("asilo", "Prime richieste di asilo", "persone", "migr_asyappctza", dict(citizen="TOTAL", applicant="FRST", sex="T", age="TOTAL", unit="PER"), 0, "Conta le richieste di protezione, non gli arrivi totali."),
]
# serie di supporto per gli indicatori derivati (non pubblicate)
SUPPORTO = [
 E("_pop", "Popolazione al 1 gennaio", "persone", "migr_pop1ctz", dict(citizen="TOTAL", age="TOTAL", sex="T", unit="NR"), 0),
 E("_pop_stran", "Popolazione straniera al 1 gennaio", "persone", "migr_pop1ctz", dict(citizen="FOR_STLS", age="TOTAL", sex="T", unit="NR"), 0),
]

def scarica(ind):
    q = [("format", "JSON"), ("lang", "EN"), ("sinceTimePeriod", str(DESDE))]
    q += [("geo", g) for g in GEO]
    q += list(ind["filtri"].items())
    url = API + ind["dataset"] + "?" + urllib.parse.urlencode(q)
    try:
        j = json.load(urllib.request.urlopen(url, timeout=60))
    except urllib.error.HTTPError as e:
        sys.exit(f"ERRORE {ind['id']}: HTTP {e.code} {e.read()[:200]!r}\n{url}")
    dims, size = j["id"], j["size"]
    idx = [list(j["dimension"][d]["category"]["index"].keys()) for d in dims]
    serie = {"IT": {}, "UE": {}}
    for k, v in j.get("value", {}).items():
        k = int(k); pos = []
        for s in reversed(size):
            pos.append(k % s); k //= s
        pos.reverse()
        key = {dims[i]: idx[i][pos[i]] for i in range(len(dims))}
        geo = "IT" if key["geo"] == "IT" else "UE"
        serie[geo][key["time"]] = v
    agg = j.get("updated") or j.get("extension", {}).get("lastUpdate") or ""
    return serie, url, agg[:10], j.get("label", "")

def ultimo_anno(serie):
    anni = sorted(serie["IT"])
    return anni[-1] if anni else None

def main():
    oggi = datetime.date.today().isoformat()
    out = {}
    grezzi = {}
    for ind in INDICATORI + SUPPORTO:
        serie, url, agg, etichetta = scarica(ind)
        if not serie["IT"]:
            sys.exit(f"ERRORE: nessun dato per l'Italia in {ind['id']}")
        grezzi[ind["id"]] = (serie, url, agg, etichetta)
        if ind["id"].startswith("_"):
            continue
        out[ind["id"]] = dict(
            id=ind["id"], titolo=ind["titolo"], unita=ind["unita"], dec=ind["dec"], nota=ind["nota"],
            fonte="Eurostat", dataset=ind["dataset"], dataset_titolo=etichetta,
            link=f"https://ec.europa.eu/eurostat/databrowser/view/{ind['dataset']}/default/table?lang=it",
            api=url, aggiornato=agg, scaricato=oggi, serie=serie, anno=ultimo_anno(serie))
    # derivato: quota di stranieri residenti
    pop, ps = grezzi["_pop"][0], grezzi["_pop_stran"][0]
    quota = {"IT": {}, "UE": {}}
    for g in ("IT", "UE"):
        for a, v in ps[g].items():
            if a in pop[g] and pop[g][a]:
                quota[g][a] = round(v / pop[g][a] * 100, 2)
    out["stranieri_quota"] = dict(
        id="stranieri_quota", titolo="Residenti con cittadinanza straniera", unita="% della popolazione", dec=1,
        nota="Calcolato come popolazione straniera e apolide / popolazione totale al 1 gennaio.",
        fonte="Eurostat (calcolo Wikicrazia)", dataset="migr_pop1ctz",
        dataset_titolo=grezzi["_pop_stran"][3],
        link="https://ec.europa.eu/eurostat/databrowser/view/migr_pop1ctz/default/table?lang=it",
        api=grezzi["_pop_stran"][1], aggiornato=grezzi["_pop_stran"][2], scaricato=oggi, serie=quota, anno=ultimo_anno(quota))
    # indicatore tratto da un documento NATO (inserito a mano, con tabella e pagina)
    nato_anni = [str(a) for a in range(2014, 2026)]
    nato_it = [1.13, 1.06, 1.17, 1.19, 1.22, 1.17, 1.58, 1.52, 1.50, 1.47, 1.50, 2.01]
    out["spesa_difesa_nato"] = dict(
        id="spesa_difesa_nato", titolo="Spesa per la difesa secondo la definizione NATO", unita="% del PIL reale", dec=2,
        nota="Stime NATO (2024 e 2025 sono stime). La definizione NATO include, per esempio, le pensioni dei militari: per questo è più alta del dato Eurostat.",
        fonte="NATO, Defence Expenditure of NATO Countries (2014-2025), tabella 3", dataset="",
        dataset_titolo="Defence Expenditure of NATO Countries (2014-2025)",
        link="https://nato.int/content/dam/nato/webready/documents/finance/def-exp-2025-en.pdf",
        api="", aggiornato="2025-08-28", scaricato=oggi, serie={"IT": dict(zip(nato_anni, nato_it)), "UE": {}}, anno="2025")
    # dossier
    doss = json.loads((ROOT / "scripts" / "dossier.json").read_text(encoding="utf8"))
    ref = re.compile(r"\{([a-z_0-9]+):(IT-\d+(?:\.\d+)?|IT|UE|anno)(?:@(\d{4}))?\}")
    def fmt(ind, v):
        s = f"{v:.{ind['dec']}f}".replace(".", ",")
        if ind["dec"] == 0 and abs(v) >= 10000:
            s = f"{int(round(v)):,}".replace(",", ".")
        return s
    def sostituisci(testo, dove):
        def r(m):
            i, campo, anno = m.group(1), m.group(2), m.group(3)
            if i not in out: sys.exit(f"ERRORE: indicatore sconosciuto {{{i}}} in {dove}")
            ind = out[i]
            if campo == "anno": return str(ind["anno"])
            if campo.startswith("IT-"):
                return fmt(ind, abs(float(campo[3:]) - ind["serie"]["IT"][ind["anno"]]))
            serie = ind["serie"]["IT" if campo == "IT" else "UE"]
            a = anno or ind["anno"]
            if a not in serie: sys.exit(f"ERRORE: manca {i} {campo} {a} in {dove}")
            return fmt(ind, serie[a])
        return ref.sub(r, testo)
    docs = {d["id"]: d for d in doss["documenti"]}
    def v(i, geo, anno=None):
        ind = out[i]; return ind["serie"][geo][anno or ind["anno"]]
    def controlla(espr, dove):
        try:
            ok = eval(espr, {"__builtins__": {}}, {"v": v})
        except Exception as ex:
            sys.exit(f"ERRORE: controllo non valutabile in {dove}: {espr} ({ex})")
        if not ok:
            sys.exit(f"ERRORE: il testo non è più coerente con i dati in {dove}: {espr}. Rivedere l'argomento in scripts/dossier.json.")
    for d in doss["dossier"]:
        for campo in ("indicatori", "documenti"):
            for rid in d.get(campo, []):
                if rid not in (out if campo == "indicatori" else docs):
                    sys.exit(f"ERRORE: {d['id']} cita {campo} inesistente {rid}")
        d["contesto"] = [sostituisci(t, d["id"]) for t in d.get("contesto", [])]
        d["limiti"] = [sostituisci(t, d["id"]) for t in d.get("limiti", [])]
        for p in d["posizioni"]:
            p["sintesi"] = sostituisci(p["sintesi"], d["id"])
            for a in p["argomenti"]:
                a["t"] = sostituisci(a["t"], d["id"])
                for cx in a.get("ctrl", []): controlla(cx, d["id"] + "/" + p["id"])
                for rid in a.get("dati", []):
                    if rid not in out: sys.exit(f"ERRORE: argomento cita dato inesistente {rid}")
                for rid in a.get("doc", []):
                    if rid not in docs: sys.exit(f"ERRORE: argomento cita documento inesistente {rid}")
    pack = dict(versione=1, generato=oggi, indicatori=out, documenti=doss["documenti"], dossier=doss["dossier"])
    testo = json.dumps(pack, ensure_ascii=False, indent=1)
    for p in (ROOT / "src" / "data" / "archivio.json", ROOT / "public" / "dati" / "archivio.json"):
        p.parent.mkdir(parents=True, exist_ok=True); p.write_text(testo, encoding="utf8")
    print(f"OK: {len(out)} indicatori, {len(doss['documenti'])} documenti, {len(doss['dossier'])} dossier ({oggi})")

if __name__ == "__main__":
    main()
