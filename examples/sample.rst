=========================================
Meadow Hill station: data format
=========================================

.. sectnum::

How the station's readings are stored and published. This document shows
what the reStructuredText viewer renders; the sidebar on the left lists
its sections.

.. contents:: Contents

Files
~~~~~

Readings are kept as text, so any tool can read them:

- ``sample.tsv``: one line an hour, tab-separated, UTF-8
- ``sample.csv``: one line a day, for spreadsheets

  - semicolons and decimal commas, Windows-1250
  - dates as ``7. 12. 2026``

- ``sample.jsonl``: the logger's log, one JSON object a line

See also `Columns`_ below, and the footnote on units [1]_.

Columns
~~~~~~~

Grid table:

+-------------+--------+-------------------------------+
| Column      | Unit   | Meaning                       |
+=============+========+===============================+
| time        | ISO    | start of the hour, local time |
+-------------+--------+-------------------------------+
| temperature | °C     | mean of T1 and T2             |
+-------------+--------+-------------------------------+
| pressure    | hPa    | at station height             |
+-------------+--------+-------------------------------+

Simple table:

=====  =========  ========
Day    Mean (°C)  Rain (mm)
=====  =========  ========
Mon    4.2        0.0
Tue    6.8        1.2
Wed    9.1        3.4
=====  =========  ========

Reading the data
~~~~~~~~~~~~~~~~

.. code:: python

   import csv

   with open("sample.tsv", newline="", encoding="utf-8") as f:
       for row in csv.DictReader(f, delimiter="\t"):
           print(row["time"], row["temperature"])

The ``code-block`` alias works the same way:

.. code-block:: javascript

   const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
   console.log(mean([4.2, 6.8, 9.1]).toFixed(1));

A literal block::

   2026-12-07T00:00	2.0	94	1013.2	2.0

Formulas
~~~~~~~~

The weekly mean is the mean of the daily means:

.. math::

   \bar{t} = \frac{1}{7}\sum_{d=1}^{7} \bar{t}_d

Inline: a day has :math:`24` readings, a week :math:`7 \times 24 = 168`.

Pictures
~~~~~~~~

.. figure:: images/sample.png
   :width: 64px

   The station's tile, a PNG next to this document.

Notes
~~~~~

.. note::

   Times are local (CET); the logger switches with daylight saving.

.. warning::

   Never edit ``sample.tsv`` while the logger runs.

.. tip::

   Open ``sample.tsv`` in this viewer to sort it by any column.

Terms
~~~~~

reading
   One line of ``sample.tsv``: the values of one hour.

gust
   The strongest three-second wind of the hour, in the note column.

Quotes
~~~~~~

   Weather is what you get; climate is what you expect.

Cross references
~~~~~~~~~~~~~~~~

- See the :ref:`reading-the-data` section.
- See the :ref:`formulas` section.

.. _reading-the-data:

Reading the data again
~~~~~~~~~~~~~~~~~~~~~~

(The heading above is the target of the first ``:ref:``.)

Navigation
~~~~~~~~~~

Links to ``.rst`` files in the same folder open in this viewer:
`navigation.rst`_.

.. _navigation.rst: navigation.rst

---------------------------------------------------------------------------

.. [1] Temperatures in °C, pressure in hPa, rain in mm, wind in m/s.
