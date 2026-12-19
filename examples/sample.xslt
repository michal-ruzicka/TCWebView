<?xml version="1.0" encoding="UTF-8"?>
<!-- Sample for the data viewer: an XSLT stylesheet, shown as written with line numbers. -->
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" indent="yes"/>
  <xsl:template match="/catalog">
    <ul>
      <xsl:for-each select="book[@lang='cs']">
        <xsl:sort select="title"/>
        <li><xsl:value-of select="title"/> (<xsl:value-of select="@year"/>)</li>
      </xsl:for-each>
    </ul>
  </xsl:template>
</xsl:stylesheet>
