#!/usr/bin/env python3
"""Write the examples in examples/ that are not edited by hand.

Every example is about the same fictional Meadow Hill weather station
(see examples/README.md). Most are plain text and edited directly; the
ones written here hold what an editor cannot keep intact: legacy code
pages (encoding-*, sample.csv), MIME with base64 and quoted-printable
parts (.eml, .mht, .mhtml), a PDF with byte offsets, a notebook with an
embedded chart, and data derived from one set of readings (sample.tsv,
sample.csv, the notebook and the e-mail agree with each other).

The output is deterministic: run it after changing it, and commit what
it writes. --check compares instead of writing (exit 1 on a difference).
Standard library only.
"""
import base64
import datetime
import json
import math
import os
import quopri
import struct
import sys
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EXAMPLES = os.path.join(ROOT, "examples")

# One week of the station, Monday 7 to Sunday 13 December 2026.
DAYS = ["2026-12-%02d" % d for d in range(7, 14)]
DAY_NAMES_CS = ["pondělí", "úterý", "středa", "čtvrtek", "pátek", "sobota", "neděle"]
MEAN_TEMP = [42, 68, 91, 75, 39, 56, 83]            # tenths of a degree Celsius
MEAN_HUMIDITY = [88, 81, 74, 79, 90, 85, 77]        # percent
MEAN_PRESSURE = [10132, 10118, 10095, 10104, 10141, 10127, 10110]   # tenths of hPa
RAIN = [0, 12, 34, 0, 0, 6, 0]                      # tenths of mm
GUSTS = {(1, 14): "gust 12 m/s", (2, 11): "gust 31 m/s", (2, 12): "gust 9 m/s", (5, 16): "gust 10 m/s"}


def tenths(n):
    return "%s%d.%d" % ("-" if n < 0 else "", abs(n) // 10, abs(n) % 10)


def hourly():
    """168 readings: each day's mean plus a daily swing that sums to zero."""
    rows = []
    for d, day in enumerate(DAYS):
        for h in range(24):
            swing = round(-24 * math.cos(2 * math.pi * (h - 3) / 24))   # tenths, odd around 15:00
            temp = MEAN_TEMP[d] + swing
            hum = MEAN_HUMIDITY[d] - round(swing / 4)
            pres = MEAN_PRESSURE[d] + round(8 * math.sin(2 * math.pi * h / 24))
            wind = 20 + (d * 7 + h * 3) % 45
            rows.append(("%sT%02d:00" % (day, h), tenths(temp), str(hum), tenths(pres), tenths(wind), GUSTS.get((d, h), "")))
    return rows


# ---------------------------------------------------------------------------
# Small writers: PNG, PDF

def png(width, height, pixel, palette):
    """An indexed PNG, two bits a pixel; pixel(x, y) gives a palette index.

    The image data is deflate's stored blocks, not compressed: zlib and
    zlib-ng compress differently, and the output must not depend on the
    Python build that writes it."""
    rows = b""
    for y in range(height):
        bits = [pixel(x, y) for x in range(width)] + [0] * (-width % 4)
        rows += b"\0" + bytes(bits[i] << 6 | bits[i + 1] << 4 | bits[i + 2] << 2 | bits[i + 3] for i in range(0, len(bits), 4))
    blocks = [rows[i:i + 65535] for i in range(0, len(rows), 65535)] or [b""]
    deflate = b"\x78\x01" + b"".join(
        bytes([i == len(blocks) - 1]) + struct.pack("<HH", len(blk), len(blk) ^ 0xFFFF) + blk for i, blk in enumerate(blocks))
    deflate += struct.pack(">I", zlib.adler32(rows))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 2, 3, 0, 0, 0))
            + chunk(b"PLTE", b"".join(bytes(c) for c in palette)) + chunk(b"IDAT", deflate) + chunk(b"IEND", b""))


WHITE, BLUE, GREY = (255, 255, 255), (31, 111, 235), (110, 119, 129)


def chart_png():
    """The week's daily means as bars, 300 x 160."""
    def pixel(x, y):
        i, r = divmod(x - 10, 40)
        if 0 <= i < 7 and r < 28 and y >= 150 - MEAN_TEMP[i] * 1.4:
            return 1
        if y == 150 and 4 <= x < 296:
            return 2
        return 0
    return png(300, 160, pixel, [WHITE, BLUE, GREY])


def pdf(lines):
    """A one-page PDF 1.4 with Helvetica text; (size, text) per line."""
    text = "".join("BT /F1 %d Tf 72 %d Td (%s) Tj ET\n" % (size, 740 - 26 * i, s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)"))
                   for i, (size, s) in enumerate(lines)).encode("latin-1")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n" % len(text) + text + b"endstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        b"<< /Title (Meadow Hill weekly report) /Producer (src/tools/make_examples.py) >>",
    ]
    out = b"%PDF-1.4\n"
    offsets = []
    for n, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % n + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % o for o in offsets)
    out += b"trailer\n<< /Size %d /Root 1 0 R /Info 6 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)
    return out


# ---------------------------------------------------------------------------
# The examples

def sample_tsv():
    head = ("time", "temperature", "humidity", "pressure", "wind", "note")
    return "".join("\t".join(r) + "\n" for r in [head] + hourly()).encode("utf-8")


def sample_csv():
    notes = ["", "slabý déšť", '"mlha; ráno, odpoledne jasno"', "", '"námraza na stožáru,\r\nočištěno v 9:40"',
             '"senzor ""T2"" vyměněn"', ""]
    rows = ["Datum;Den;Teplota (°C);Vlhkost (%);Tlak (Pa);Srážky (mm);Poznámka"]
    for d in range(7):
        rows.append(";".join([
            "%d. 12. 2026" % (7 + d), DAY_NAMES_CS[d], tenths(MEAN_TEMP[d]).replace(".", ","), str(MEAN_HUMIDITY[d]),
            "{:,}".format(MEAN_PRESSURE[d] * 10).replace(",", " "), tenths(RAIN[d]).replace(".", ","), notes[d]]))
    return ("\r\n".join(rows) + "\r\n").encode("cp1250")


def sample_ipynb():
    def lines(s):
        return s.splitlines(True)
    readings = hourly()
    mean = sum(float(r[1]) for r in readings) / len(readings)
    daily = "".join("<tr><th>%s</th><td>%s</td><td>%d</td></tr>\n" % (DAYS[d], tenths(MEAN_TEMP[d]), MEAN_HUMIDITY[d]) for d in range(3))
    cells = [
        {"cell_type": "markdown", "metadata": {}, "source": lines(
            "# Meadow Hill: a week of temperatures\n\n"
            "Markdown cells, highlighted code and the outputs saved with the notebook\n"
            "are shown; nothing is run.\n\n"
            "The daily mean of $n$ hourly readings $t_i$ is\n\n"
            "$$\\bar{t} = \\frac{1}{n}\\sum_{i=1}^{n} t_i$$\n")},
        {"cell_type": "code", "execution_count": 1, "metadata": {}, "source": lines(
            "import pandas as pd\n\n"
            "week = pd.read_csv(\"sample.tsv\", sep=\"\\t\", parse_dates=[\"time\"])\n"
            "print(len(week), \"readings\")\n"
            "week[\"temperature\"].mean()"),
         "outputs": [{"output_type": "stream", "name": "stdout", "text": ["%d readings\n" % len(readings)]},
                     {"output_type": "execute_result", "execution_count": 1, "metadata": {},
                      "data": {"text/plain": [repr(round(mean, 6))]}}]},
        {"cell_type": "code", "execution_count": 2, "metadata": {}, "source": lines(
            "daily = week.resample(\"D\", on=\"time\").mean(numeric_only=True)\n"
            "daily[[\"temperature\", \"humidity\"]].head(3)"),
         "outputs": [{"output_type": "execute_result", "execution_count": 2, "metadata": {}, "data": {
             "text/plain": lines("            temperature  humidity\ntime                             \n"
                                 + "".join("%s  %11s  %8d\n" % (DAYS[d], tenths(MEAN_TEMP[d]), MEAN_HUMIDITY[d]) for d in range(3)).rstrip("\n")),
             "text/html": lines("<table>\n<thead><tr><th>time</th><th>temperature</th><th>humidity</th></tr></thead>\n<tbody>\n"
                                + daily + "</tbody>\n</table>")}}]},
        {"cell_type": "code", "execution_count": 3, "metadata": {}, "source": lines(
            "ax = daily[\"temperature\"].plot.bar(title=\"Daily mean, °C\")"),
         "outputs": [{"output_type": "display_data", "metadata": {}, "data": {
             "image/png": base64.b64encode(chart_png()).decode(), "text/plain": ["<Figure size 600x320 with 1 Axes>"]}}]},
        {"cell_type": "markdown", "metadata": {}, "source": lines(
            "## Outside the week\n\n"
            "Asking for a day the file does not hold fails; the traceback is saved with\n"
            "the notebook, and shown without its terminal colours:\n")},
        {"cell_type": "code", "execution_count": 4, "metadata": {}, "source": lines("daily.loc[\"2026-12-14\"]"),
         "outputs": [{"output_type": "error", "ename": "KeyError", "evalue": "'2026-12-14'", "traceback": [
             "\u001b[0;31m---------------------------------------------------------------------------\u001b[0m",
             "\u001b[0;31mKeyError\u001b[0m                                  Traceback (most recent call last)",
             "Cell \u001b[0;32mIn[4], line 1\u001b[0m\n\u001b[0;32m----> 1\u001b[0m \u001b[43mdaily\u001b[49m\u001b[38;5;241;43m.\u001b[39;49m"
             "\u001b[43mloc\u001b[49m[\u001b[38;5;124m\"\u001b[39m\u001b[38;5;124m2026-12-14\u001b[39m\u001b[38;5;124m\"\u001b[39m]",
             "\u001b[0;31mKeyError\u001b[0m: '2026-12-14'"]}]},
    ]
    nb = {"cells": cells, "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
                                       "language_info": {"name": "python", "version": "3.13.1"}},
          "nbformat": 4, "nbformat_minor": 5}
    return (json.dumps(nb, indent=1, ensure_ascii=False) + "\n").encode("utf-8")


def sample_pdf():
    lines = [(22, "Meadow Hill weather station"), (14, "Weekly report, 7 - 13 December 2026"), (11, "")]
    for d in range(7):
        lines.append((11, "%s   mean %s C   humidity %d %%   rain %s mm" % (DAYS[d], tenths(MEAN_TEMP[d]), MEAN_HUMIDITY[d], tenths(RAIN[d]))))
    lines += [(11, ""), (11, "Warmest day: Wednesday (9.1 C). A gust of 31 m/s on Wednesday at 11:00."),
              (9, "TCWebView example: shown by the web engine's own PDF viewer.")]
    return pdf(lines)


def sample_eml():
    """Built line by line: the email package folds headers differently from
    one Python version to the next."""
    rows = "".join("<tr><td>%s</td><td>%s</td><td>%s</td></tr>" % (DAYS[d], tenths(MEAN_TEMP[d]), tenths(RAIN[d])) for d in range(7))
    text = ("Meadow Hill, week 50\n\nMean temperature 6.5 \u00b0C, warmest Wednesday (9.1 \u00b0C).\n"
            "Rain on three days, 5.2 mm in all.\n\nThe readings and the report are attached.\n")
    html = ("<html><body style=\"font-family: sans-serif\"><h2>Meadow Hill, week 50</h2>"
            "<p>Mean temperature <b>6.5 \u00b0C</b>, warmest Wednesday (9.1 \u00b0C).</p>"
            "<img src=\"cid:chart@station.example.com\" alt=\"Daily mean temperature\">"
            "<table border=\"1\" cellpadding=\"4\"><tr><th>Day</th><th>\u00b0C</th><th>Rain (mm)</th></tr>" + rows + "</table>"
            "<p>The readings and the report are attached.</p></body></html>\n")
    year = "time,temperature\n" + "".join("%sT%02d:00,%s\n" % (
        datetime.date(2026, 1, 1) + datetime.timedelta(days=day), h,
        tenths(round(80 - 90 * math.cos(2 * math.pi * (day - 15) / 365)) + (day * 7 + h * 13) % 41 - 20))
        for day in range(365) for h in range(24))

    def attachment(mime, name, data):
        return ["--" + MIXED, "Content-Type: %s; name=\"%s\"" % (mime, name), "Content-Transfer-Encoding: base64",
                "Content-Disposition: attachment; filename=\"%s\"" % name, "", b64(data)]
    MIXED, ALT, REL = "----=_Mixed_0", "----=_Alternative_1", "----=_Related_2"
    lines = [
        "From: Meadow Hill station <station@example.com>",
        "To: Observers <observers@example.com>",
        "Subject: =?utf-8?q?Weekly_report=3A_7=E2=80=9313_December=2C_warmest_9=2E1_=C2=B0C?=",
        "Date: Mon, 14 Dec 2026 07:00:00 +0100",
        "Message-ID: <weekly-2026-50@station.example.com>",
        "MIME-Version: 1.0",
        "Content-Type: multipart/mixed; boundary=\"%s\"" % MIXED, "",
        "--" + MIXED, "Content-Type: multipart/alternative; boundary=\"%s\"" % ALT, "",
        "--" + ALT, "Content-Type: text/plain; charset=\"utf-8\"", "Content-Transfer-Encoding: quoted-printable", "",
        qp(text.encode("utf-8")),
        "--" + ALT, "Content-Type: multipart/related; boundary=\"%s\"" % REL, "",
        "--" + REL, "Content-Type: text/html; charset=\"utf-8\"", "Content-Transfer-Encoding: base64", "",
        b64(html.encode("utf-8")),
        "--" + REL, "Content-Type: image/png; name=\"chart.png\"", "Content-Transfer-Encoding: base64",
        "Content-ID: <chart@station.example.com>", "Content-Disposition: inline; filename=\"chart.png\"", "",
        b64(chart_png()),
        "--" + REL + "--", "", "--" + ALT + "--", ""]
    lines += attachment("text/plain; charset=\"utf-8\"", "notes.txt", b"Mast inspected on Friday; sensor T2 replaced on Saturday.\n")
    lines += attachment("application/pdf", "weekly-report.pdf", sample_pdf())
    lines += attachment("text/csv; charset=\"utf-8\"", "readings-2026.csv", year.encode("utf-8"))
    lines += ["--" + MIXED + "--", ""]
    return "\r\n".join(lines).encode("ascii")


def mime_page(saved_by, subject, location, parts, date="Mon, 14 Dec 2026 08:15:00 +0100"):
    """A web archive: multipart/related with the parts as (headers, body) pairs."""
    out = ["From: <%s>" % saved_by, "Snapshot-Content-Location: " + location, "Subject: " + subject, "Date: " + date,
           "MIME-Version: 1.0", "Content-Type: multipart/related;", '\ttype="text/html";', '\tboundary="----=_Page_0"', ""]
    for headers, body in parts:
        out += ["------=_Page_0"] + headers + ["", body]
    out += ["------=_Page_0--", ""]
    return "\r\n".join(out).encode("ascii")


def qp(data):
    return quopri.encodestring(data).decode("ascii").replace("\r\n", "\n").replace("\n", "\r\n")


def b64(data):
    s = base64.b64encode(data).decode("ascii")
    return "\r\n".join(s[i:i + 76] for i in range(0, len(s), 76))


STATION_CSS = (b"body { font-family: Georgia, serif; max-width: 46em; margin: 1em auto; color: #223; }\n"
               b"h1 { color: #1f6feb; } nav a { margin-right: 1em; } table { border-collapse: collapse; }\n"
               b"td, th { border: 1px solid #99a; padding: 2px 8px; text-align: right; }\n")


def sample_mhtml():
    base = "http://station.example.com/"
    sections = [("today", "Today", "<p>Mostly cloudy, 8.3 °C at noon, light wind from the south-west.</p>"),
                ("week", "This week", "<table><tr><th>Day</th><th>Mean °C</th></tr>" + "".join(
                    "<tr><td>%s</td><td>%s</td></tr>" % (DAYS[d], tenths(MEAN_TEMP[d])) for d in range(7)) + "</table>"),
                ("chart", "Chart", '<p><img src="%schart.png" alt="Daily mean temperature"></p>' % base),
                ("about", "About the station", "<p>Meadow Hill is a hobby station on a hill above the village: a 10 m mast,"
                 " two temperature sensors, a rain gauge and a logger that writes a reading every hour.</p>" * 3)]
    html = ('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Meadow Hill weather</title>'
            '<link rel="stylesheet" href="%sstyle.css"></head><body><h1>Meadow Hill weather</h1><nav>' % base
            + "".join('<a href="#%s">%s</a>' % (i, t) for i, t, _ in sections) + "</nav>"
            + "".join('<h2 id="%s">%s</h2>%s<p><a href="#">Back to the top</a></p>' % s for s in sections)
            + "</body></html>\n")
    return mime_page("Saved by Blink", "Meadow Hill weather", base, [
        (["Content-Type: text/html", "Content-ID: <frame-0@mhtml.blink>", "Content-Transfer-Encoding: quoted-printable",
          "Content-Location: " + base], qp(html.encode("utf-8"))),
        (["Content-Type: text/css", "Content-Transfer-Encoding: quoted-printable", "Content-Location: %sstyle.css" % base], qp(STATION_CSS)),
        (["Content-Type: image/png", "Content-Transfer-Encoding: base64", "Content-Location: %schart.png" % base], b64(chart_png())),
    ])


def sample_mht():
    base = "http://station.example.com/about/"
    html = ("<html><head><meta http-equiv=\"Content-Type\" content=\"text/html; charset=windows-1252\">"
            "<title>About Meadow Hill</title><link rel=\"stylesheet\" href=\"../style.css\"></head><body>"
            "<h1>About Meadow Hill</h1><p>The station started in 2019 with one thermometer on a fence post. "
            "Today it has a 10 m mast, two temperature sensors (T1 and T2), a rain gauge and a logger.</p>"
            "<p><img src=\"logo.png\" alt=\"logo\"> Readings are published every hour · since 2019 · free to use.</p>"
            "<p>Built by volunteers; caf\xe9 meetings every first Friday.</p></body></html>\r\n")
    logo = png(48, 48, lambda x, y: 1 if (x - 24) ** 2 + (y - 24) ** 2 < 400 else 0, [WHITE, BLUE])
    return mime_page("Saved by Windows Internet Explorer 11", "=?windows-1252?Q?About_Meadow_Hill_=B7_station?=", base, [
        (["Content-Type: text/html;", '\tcharset="windows-1252"', "Content-Transfer-Encoding: quoted-printable",
          "Content-Location: " + base], qp(html.encode("cp1252"))),
        (["Content-Type: text/css;", '\tcharset="iso-8859-1"', "Content-Transfer-Encoding: quoted-printable",
          "Content-Location: http://station.example.com/style.css"], qp(STATION_CSS)),
        (["Content-Type: image/png", "Content-Transfer-Encoding: base64", "Content-Location: %slogo.png" % base], b64(logo)),
    ])


JA_TITLE = "Meadow Hill 気象観測所"
JA_WEEK = ["月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日", "日曜日"]


def encoded_all(data):
    """Quoted-printable with every byte escaped, as some tools save pages."""
    s = "".join("=%02X" % b for b in data)
    return "=\r\n".join(s[i:i + 510] for i in range(0, len(s), 510))


WEEKDAYS_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
SKY_EN = ["Clear, light wind", "Partly cloudy", "Overcast, no rain", "Light rain", "Fog in the morning"]


def large_mht():
    """A plain English archive page over 1 MB, to show a big MHT loads.

    Charset handling has its own examples (encoding-*), so this one is
    UTF-8, declared as such. Every byte is quoted-printable-escaped, as
    some tools save pages, which is also what takes it past 1 MB.
    """
    start = datetime.datetime(2026, 1, 1)
    rows = []
    for n in range(4400):
        t = start + datetime.timedelta(hours=n)
        rows.append("<tr><td>%s</td><td>%s</td><td>%s \u00b0C</td><td>%s</td></tr>\n" % (
            t.strftime("%Y-%m-%d %H:00"), WEEKDAYS_EN[t.weekday()],
            tenths((n * 37) % 300 - 100), SKY_EN[n % len(SKY_EN)]))
    html = ('<html><head><meta charset="utf-8"><title>Meadow Hill weather station: hourly archive</title>'
            '<link rel="stylesheet" href="large.css"></head>'
            '<body><h1>Meadow Hill weather station: hourly archive</h1><p><img src="large.png" alt="logo"> '
            "Hourly readings from 1 January to 3 July 2026, %d rows.</p>"
            "<table>\n<tr><th>Time</th><th>Day</th><th>Temperature</th><th>Sky</th></tr>\n%s</table></body></html>\n"
            % (len(rows), "".join(rows)))
    page = "file:///C:/station/archive.htm"
    return mime_page("Saved by Windows Internet Explorer 11", "Meadow Hill archive", page, [
        (['Content-Type: text/html; charset="utf-8"', "Content-Transfer-Encoding: quoted-printable", "Content-Location: " + page],
         encoded_all(html.encode("utf-8"))),
        (["Content-Type: text/css", "Content-Transfer-Encoding: quoted-printable", "Content-Location: file:///C:/station/large.css"],
         qp(b"body { font-family: sans-serif; } td, th { padding: 0 6px; text-align: left; }\n")),
        (["Content-Type: image/png", "Content-Transfer-Encoding: base64", "Content-Location: file:///C:/station/large.png"],
         b64(png(16, 16, lambda x, y: 1, [WHITE, BLUE]))),
    ])


def ja_page(title, meta, note):
    head = '<meta charset="utf-8">' if meta else ""
    return ("<html><head>%s<title>%s</title></head><body><h1>%s</h1><p>%s</p><ul>%s</ul></body></html>\n" % (
        head, title, JA_TITLE, note, "".join("<li>%s: 平均気温 %s °C</li>" % (JA_WEEK[d], tenths(MEAN_TEMP[d]))
                                              for d in range(7))))


def encoding_files():
    files = {
        "encoding-euc-jp.html": ja_page("EUC-JP", False, "週間報告です。このファイルは EUC-JP で書かれていて、文字コードの宣言はありません。"
                                         "今週は晴れの日が多く、水曜日が一番暖かくなりました。週末は北風が強く、気温が下がりました。"
                                         "観測所の機器はすべて正常に動いています。来週の点検は月曜日の午前中に行う予定です。"
                                         "雨量計と風速計の記録は、毎日の報告と同じ形式で保存されています。").encode("euc_jp"),
        "encoding-shift-jis.html": ja_page("Shift_JIS", False, "週間報告です。このファイルは Shift_JIS で書かれていて、meta charset タグはありません。").encode("shift_jis"),
        "encoding-shift-jis-wrongmeta.html": ja_page("Shift_JIS, wrong meta", True,
                                                     "週間報告です。このファイルは Shift_JIS ですが、meta タグは誤って UTF-8 と宣言しています。").encode("shift_jis"),
    }
    text = ("%s の週間報告です。\n\nこのメールは Shift_JIS で書かれていて、文字コードの宣言はありません。\n"
            "平均気温は 6.5 °C、一番暖かかったのは水曜日でした。\n" % JA_TITLE).encode("shift_jis")
    files["encoding-shift-jis.eml"] = "\r\n".join([
        "From: Meadow Hill station <station@example.com>", "To: Observers <observers@example.com>",
        "Subject: Weekly report (Shift_JIS, no charset)", "Date: Mon, 14 Dec 2026 07:05:00 +0100", "MIME-Version: 1.0",
        "Content-Type: text/plain", "Content-Transfer-Encoding: base64", "", b64(text), ""]).encode("ascii")
    html = ja_page("Weekly report", False, "このメールは Shift_JIS で書かれていますが、ヘッダーは UTF-8 と宣言しています。").encode("shift_jis")
    files["encoding-wrong-charset.eml"] = "\r\n".join([
        "From: Meadow Hill station <station@example.com>", "To: Observers <observers@example.com>",
        "Subject: Weekly report (Shift_JIS declared as UTF-8)", "Date: Mon, 14 Dec 2026 07:10:00 +0100", "MIME-Version: 1.0",
        'Content-Type: multipart/alternative; boundary="----=_Alternative_0"', "", "------=_Alternative_0",
        'Content-Type: text/html; charset="utf-8"', "Content-Transfer-Encoding: base64", "Content-ID: <body@station.example.com>",
        "", b64(html), "------=_Alternative_0--", ""]).encode("ascii")
    page = ja_page("Weekly report", False, "このページは Shift_JIS で書かれていますが、MIME ヘッダーは UTF-8 と宣言しています。").encode("shift_jis")
    files["encoding-wrong-charset.mht"] = mime_page("Saved by Windows Internet Explorer 11", "Meadow Hill (wrong charset)",
                                                    "file:///C:/station/report.htm", [
        (['Content-Type: text/html; charset="utf-8"', "Content-Transfer-Encoding: quoted-printable",
          "Content-Location: file:///C:/station/report.htm"], encoded_all(page))])
    return files


def outputs():
    files = {
        "sample.tsv": sample_tsv(),
        "sample.csv": sample_csv(),
        "sample.ipynb": sample_ipynb(),
        "sample.pdf": sample_pdf(),
        "sample.eml": sample_eml(),
        "sample.mhtml": sample_mhtml(),
        "sample.mht": sample_mht(),
        "large.mht": large_mht(),
    }
    files.update(encoding_files())
    return files


def main():
    check = "--check" in sys.argv[1:]
    stale = []
    for name, data in sorted(outputs().items()):
        path = os.path.join(EXAMPLES, name)
        old = open(path, "rb").read() if os.path.exists(path) else None
        if old == data:
            continue
        stale.append(name)
        if not check:
            with open(path, "wb") as f:
                f.write(data)
    for name in stale:
        print(("make_examples: differs: " if check else "make_examples: wrote ") + name, file=sys.stderr)
    if check and stale:
        sys.exit(1)


if __name__ == "__main__":
    main()
