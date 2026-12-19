# Meadow Hill station handbook

The handbook of the Meadow Hill weather station, a small hobby station on
a hill above the village. It shows what the Markdown viewer renders: the
sidebar on the left lists the headings below.

> [!NOTE]
> Every file in this folder is about the same station. `README.md` lists
> them all.

## The station

| Part | Model | Height | Since |
| :--- | :--- | ---: | :---: |
| Mast | aluminium, guyed | 10 m | 2019 |
| Temperature sensors T1, T2 | PT1000 in a radiation shield | 2 m | 2019 |
| Rain gauge | tipping bucket, 0.2 mm | 1 m | 2021 |
| Logger | single-board computer | — | 2023 |

![The station's tile](images/sample.png)

- [x] Mast inspected (Friday)
- [x] Sensor T2 replaced (Saturday)
- [ ] Rain gauge cleaned

## How a reading travels

```mermaid
graph LR
    S[Sensors] -- every hour --> L(Logger)
    L --> C[sample.tsv]
    L --> J[sample.jsonl log]
    C --> N((Notebook))
    C --> R[Weekly e-mail]
```

The logger is configured in `sample.toml`; its Python code changes arrive
as patches (`sample.patch`, `sample.diff`).

## Formulas

The dew point $T_d$ from temperature $T$ (°C) and relative humidity $RH$
(%), after Magnus:

$$\gamma = \ln\frac{RH}{100} + \frac{b\,T}{c + T}, \qquad T_d = \frac{c\,\gamma}{b - \gamma}$$

with $b = 17.62$ and $c = 243.12\ \text{°C}$.[^magnus]

## Code

Reading the hourly file in Python:

```python
import csv

with open("sample.tsv", newline="", encoding="utf-8") as f:
    rows = list(csv.DictReader(f, delimiter="\t"))
warmest = max(rows, key=lambda r: float(r["temperature"]))
print(f"{len(rows)} readings, warmest {warmest['temperature']} °C at {warmest['time']}")
```

Inline code such as `T2` stays as written; *emphasis*, **strong** and
~~struck~~ text work as usual.

## Links

- [The station's diary](navigation.md) opens in this viewer (links to
  `.md` files in the same folder do).
- [Formulas](#formulas) scrolls within this page.

> [!WARNING]
> The mast is out of bounds in a thunderstorm.

[^magnus]: Coefficients for −45 °C to 60 °C over water.
