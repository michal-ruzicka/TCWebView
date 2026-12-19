<?xml version="1.0" encoding="UTF-8"?>
<!-- Meadow Hill: turns sample.xml into an HTML table (XSLT 1.0). -->
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" indent="yes"/>
  <xsl:template match="/week">
    <html>
      <head><title><xsl:value-of select="@station"/></title></head>
      <body>
        <h1><xsl:value-of select="@station"/>, week from <xsl:value-of select="@from"/></h1>
        <table border="1">
          <tr><th>Day</th><th>°C</th><th>Humidity</th><th>Rain (mm)</th><th>Note</th></tr>
          <xsl:for-each select="day">
            <xsl:sort select="temperature" data-type="number" order="descending"/>
            <tr>
              <td><xsl:value-of select="@name"/></td>
              <td><xsl:value-of select="temperature"/></td>
              <td><xsl:value-of select="humidity"/> %</td>
              <td><xsl:value-of select="rain"/></td>
              <td><xsl:value-of select="note"/></td>
            </tr>
          </xsl:for-each>
        </table>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
