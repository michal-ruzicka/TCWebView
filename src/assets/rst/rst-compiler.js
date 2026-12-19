(function(global, factory) {
	typeof exports === "object" && typeof module !== "undefined" ? factory(exports, require("katex"), require("shiki")) : typeof define === "function" && define.amd ? define([
		"exports",
		"katex",
		"shiki"
	], factory) : (global = typeof globalThis !== "undefined" ? globalThis : global || self, factory(global.RstCompiler = {}, global.katex, global.shiki));
})(this, function(exports, katex, shiki) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	//#region \0rolldown/runtime.js
	var __create = Object.create;
	var __defProp = Object.defineProperty;
	var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
	var __getOwnPropNames = Object.getOwnPropertyNames;
	var __getProtoOf = Object.getPrototypeOf;
	var __hasOwnProp = Object.prototype.hasOwnProperty;
	var __commonJSMin = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);
	var __copyProps = (to, from, except, desc) => {
		if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
			key = keys[i];
			if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
				get: ((k) => from[k]).bind(null, key),
				enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
			});
		}
		return to;
	};
	var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", {
		value: mod,
		enumerable: true
	}) : target, mod));
	//#endregion
	katex = __toESM(katex);
	//#region src/Lexer/tokenizeInput.ts
	function tokenizeInput(input) {
		const tokens = new Array();
		let idx = 0;
		while (idx < input.length) {
			const idxOfNextNewLine = input.indexOf("\n", idx);
			const start = idx;
			const end = idxOfNextNewLine === -1 ? input.length : idxOfNextNewLine;
			const str = input.slice(start, end);
			tokens.push({
				idx,
				str
			});
			idx = end + 1;
		}
		return tokens;
	}
	//#endregion
	//#region src/RstNode/RstNode.ts
	var RstNode = class {
		source;
		children;
		_registration;
		_parent = null;
		constructor(registrar, source, children = []) {
			this.source = source;
			this.children = children;
			for (const child of this.children) child._parent = this;
			this._registration = registrar.registerNewNode(this);
		}
		toObject() {
			const root = { type: this.nodeType };
			if (this.shouldExportPlainText) root.text = this.textContent;
			else if (this.shouldExportChildren) root.children = this.children.map((child) => child.toObject());
			return root;
		}
		toJSON() {
			return {
				type: this.nodeType,
				data: {},
				source: this.source,
				children: this.children.map((child) => child.toJSON())
			};
		}
		equals(other) {
			return this === other;
		}
		get parent() {
			return this._parent;
		}
		get id() {
			return this._registration.id;
		}
		get nthOfType() {
			return this._registration.nthOfType;
		}
		get isInlineNode() {
			return false;
		}
		get willRenderVisibleContent() {
			return true;
		}
		/**
		* When exporting node with toObject, if this function returns true, then the node will simply be
		*  {
		*      type: TYPE,
		*      text: node.textContent,
		*  }
		*/
		get shouldExportPlainText() {
			return this.children.length === 1 && (this.children[0].nodeType === "Text" || this.children[0].nodeType === "Paragraph" && this.children[0].shouldExportPlainText);
		}
		get shouldExportChildren() {
			return this.children.length > 0;
		}
		get textContent() {
			let str = "";
			for (const child of this.children) str += child.textContent;
			return str;
		}
		get rawTextContent() {
			let str = "";
			for (const child of this.children) str += child.rawTextContent;
			return str;
		}
		get lineNums() {
			const start = this.source.startLineIdx + 1;
			const end = this.source.endLineIdx;
			return `line:${start === end ? `${start}` : `${start}-${end}`}`;
		}
		toShortString() {
			return `${this.nodeType} id:${this.id} children:${this.children.length}`;
		}
		toString(depth = 0) {
			const selfTab = "  ".repeat(depth);
			const childTab = "  ".repeat(depth + 1);
			let str = selfTab + `[${this.toShortString()}] (${this.lineNums})\n`;
			if (this.shouldExportPlainText) for (const line of this.textContent.split("\n")) str += childTab + `"${line}"\n`;
			else for (const child of this.children) str += child.toString(depth + 1);
			return str;
		}
		getRoot() {
			let currNode = this;
			while (true) {
				if (!currNode.parent) return currNode;
				currNode = currNode.parent;
			}
		}
		getParent(expectedParentType) {
			if (!this._parent) return null;
			if (this._parent.nodeType !== expectedParentType) return null;
			return this._parent;
		}
		isFirstChild() {
			if (!this._parent) return true;
			return this._parent.children.at(0) === this;
		}
		getMyIndexInParent() {
			const idx = this._parent?.children.findIndex((child) => child === this);
			if (idx === void 0 || idx < 0) return null;
			return idx;
		}
		getPrevSibling() {
			if (!this._parent) return null;
			let prev = null;
			for (const child of this._parent.children) {
				if (child === this) return prev;
				prev = child;
			}
			return null;
		}
		getNextSibling() {
			if (!this._parent) return null;
			let prev = null;
			for (const child of this._parent.children) {
				if (prev === this) return child;
				prev = child;
			}
			return null;
		}
		getPrevNodeInTree() {
			let currNode = this;
			let prevSibling = null;
			while (currNode !== null) {
				prevSibling = currNode.getPrevSibling();
				if (prevSibling) return prevSibling;
				currNode = currNode._parent;
			}
			return null;
		}
		getNextNodeInTree() {
			let currNode = this;
			let nextSibling = null;
			while (currNode !== null) {
				nextSibling = currNode.getNextSibling();
				if (nextSibling) return nextSibling;
				currNode = currNode._parent;
			}
			return null;
		}
		hasChild(pred) {
			let res = false;
			for (const child of this.children) {
				res ||= pred(child) || child.hasChild(pred);
				if (res) return true;
			}
			return res;
		}
		findChildWithTextContent(needle) {
			if (this.textContent === needle) return this;
			for (const child of this.children) {
				const res = child.findChildWithTextContent(needle);
				if (res) return res;
			}
			return null;
		}
		findFirstChild(targetNodeType) {
			for (const child of this.children) {
				if (child.nodeType === targetNodeType) return child;
				const grandChild = child.findFirstChild(targetNodeType);
				if (grandChild) return grandChild;
			}
			return null;
		}
		findAllChildren(targetNodeType) {
			const foundNodes = new Array();
			const dfs = (node) => {
				if (node.nodeType === targetNodeType) foundNodes.push(node);
				for (const child of node.children) dfs(child);
			};
			dfs(this);
			return foundNodes;
		}
	};
	//#endregion
	//#region src/utils/removeEscapeChar.ts
	function removeEscapeChar(origText, isUrl = false) {
		let newText = "";
		for (let i = 0; i < origText.length; i++) {
			const char = origText[i];
			if (char !== "\\") {
				newText += char;
				continue;
			}
			const nextChar = origText.at(i + 1);
			if (nextChar === void 0) newText += "\\";
			else if (!/\s/.test(nextChar)) newText += nextChar;
			else if (/\s/.test(nextChar) && isUrl) newText += " ";
			i += 1;
		}
		return newText;
	}
	//#endregion
	//#region src/RstNode/Inline/Text.ts
	var RstText = class RstText extends RstNode {
		rawText;
		constructor(registrar, source, rawText) {
			super(registrar, source);
			this.rawText = rawText;
		}
		toObject() {
			const root = super.toObject();
			root.text = this.textContent;
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { rawText: this.rawText };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			return new RstText(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstText(registrar, structuredClone(this.source), this.rawText);
		}
		get nodeType() {
			return "Text";
		}
		get isInlineNode() {
			return true;
		}
		get shouldExportPlainText() {
			return this.nodeType === "Text";
		}
		get textContent() {
			return removeEscapeChar(this.rawText);
		}
		get rawTextContent() {
			return this.rawText;
		}
		toShortString() {
			return `${super.toShortString()} len:${this.textContent.length}`;
		}
		toString(depth = 0) {
			const selfTab = "  ".repeat(depth);
			const childTab = "  ".repeat(depth + 1);
			let str = selfTab + `[${this.toShortString()}] (${this.lineNums})\n`;
			for (const line of this.textContent.split("\n")) str += childTab + `"${line}"\n`;
			return str;
		}
	};
	//#endregion
	//#region src/SimpleName.ts
	var simpleNameReStr = "(?:[a-zA-Z][a-zA-Z0-9_.:+<>]*?)";
	/**
	* This function converts origName to normalized form for cross-referencing between documents and for output
	*
	* Note:
	*      This function is slightly more strict than internal name normalization
	*      For internal names, the specs allow some other non-alphanumeric characters e.g. "some:text"
	*      However for external names, the normalization is more strict i.e. this function
	*      To keep things simple and to avoid having two normalized forms, we just normalize to this final form
	*/
	function normalizeSimpleName(origName) {
		origName = origName.normalize("NFD").replaceAll(/[\u0300-\u036f]/g, "");
		origName = origName.toLowerCase();
		origName = origName.replaceAll(/[^a-zA-Z0-9\-_.:+<>]/g, "-");
		origName = origName.replaceAll(/-{2,}/g, "-");
		origName = origName.replace(/^[-]*/, "");
		origName = origName.replace(/[-]*$/, "");
		return origName;
	}
	function sanitizeSimpleName(origName) {
		origName = origName.normalize("NFD").replaceAll(/[\u0300-\u036f]/g, "");
		origName = origName.toLowerCase();
		origName = origName.replaceAll(/[^a-zA-Z0-9]/g, "-");
		origName = origName.replaceAll(/-{2,}/g, "-");
		origName = origName.replace(/^[-\d]*/, "");
		origName = origName.replace(/[-]*$/, "");
		return origName;
	}
	function isSimpleName(text) {
		return new RegExp(`^${simpleNameReStr}$`).test(text);
	}
	//#endregion
	//#region src/RstNode/Inline/CitationRef.ts
	var RstCitationRef = class RstCitationRef extends RstText {
		static reviveRstNodeFromJson(registrar, json) {
			return new RstCitationRef(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstCitationRef(registrar, structuredClone(this.source), this.rawText);
		}
		get nodeType() {
			return "CitationRef";
		}
		static isValidText(bodyText) {
			return isSimpleName(bodyText);
		}
	};
	//#endregion
	//#region src/RstNode/Inline/Emphasis.ts
	var RstEmphasis = class RstEmphasis extends RstText {
		static reviveRstNodeFromJson(registrar, json) {
			return new RstEmphasis(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstEmphasis(registrar, structuredClone(this.source), this.rawText);
		}
		get nodeType() {
			return "Emphasis";
		}
	};
	//#endregion
	//#region src/RstNode/Inline/FootnoteRef.ts
	var RstFootnoteRef = class RstFootnoteRef extends RstText {
		toObject() {
			const root = super.toObject();
			root.data = {
				isManualLabelNum: this.isManualLabelNum,
				isAutoSymbol: this.isAutoSymbol
			};
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			return new RstFootnoteRef(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstFootnoteRef(registrar, structuredClone(this.source), this.rawText);
		}
		get nodeType() {
			return "FootnoteRef";
		}
		get isManualLabelNum() {
			return /^[1-9]\d*$/.test(this.rawText);
		}
		get isAutoSymbol() {
			return this.rawText === "*";
		}
		static isValidText(bodyText) {
			if (/^[1-9]\d*$/.test(bodyText)) return true;
			if (bodyText === "#") return true;
			if (bodyText.startsWith("#") && isSimpleName(bodyText.substring(1))) return true;
			if (bodyText === "*") return true;
			return false;
		}
	};
	//#endregion
	//#region src/utils/parseEmbededRef.ts
	var urlRe = /[a-zA-Z][\w.\-+]*:(?:\/\/)?[A-Za-z0-9\-._~:/?#[\]\\@!$&'()*+,;=]{3,}(?=\s|$|>)/;
	var emailRe = /[a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+/;
	var filePathRe = /\/?(?:[\w.\-+]+\/)+(?<fileName>\w+)(?:\.(?<fileExt>\w+))?/;
	var standaloneHyperlinkRefReStr = [
		`(?:(?<simpleName>${simpleNameReStr})(?<simpleNameTail>__?))`,
		`<(?<embedUrl>${urlRe.source})>`,
		`(?<url>${urlRe.source})`,
		`<(?<embedEmail>${emailRe.source})>`,
		`(?<email>${emailRe.source})`
	].join("|");
	var embededUrlRe = /* @__PURE__ */ new RegExp("^(?:(?<label>(?:.|\n)+?)\\s?)?(?<!\\\\)<(?<target>.+)(?<!\\\\)>$");
	function parseEmbededRef(rawText, targetMightBeEmail = false) {
		const urlMatch = embededUrlRe.exec(rawText);
		const rawLabel = urlMatch?.groups?.label ?? urlMatch?.groups?.target ?? rawText;
		const rawTarget = urlMatch?.groups?.target ?? rawText;
		const escapedLabel = removeEscapeChar(rawLabel);
		const escapedTarget = removeEscapeChar(rawTarget);
		const isEmbeded = Boolean(urlMatch?.groups?.target);
		const isUrl = new RegExp(`^${urlRe.source}$`).test(escapedTarget);
		const isEmail = targetMightBeEmail && new RegExp(`^${emailRe.source}$`).test(escapedTarget);
		const isFilePath = new RegExp(`^${filePathRe.source}$`).test(escapedTarget);
		return {
			label: escapedLabel.startsWith("mailto:") ? escapedLabel.substring(7) : escapedLabel,
			target: isEmail ? `mailto:${escapedTarget}` : escapedTarget,
			isAlias: (() => {
				if (isEmbeded) return rawTarget.endsWith("_") && !rawTarget.endsWith("\\_");
				if (isUrl || isEmail || isFilePath) return false;
				return true;
			})(),
			isEmbeded
		};
	}
	//#endregion
	//#region src/RstNode/Inline/HyperlinkRef.ts
	var RstHyperlinkRef = class RstHyperlinkRef extends RstText {
		isAnonymous;
		embededInfo;
		constructor(registrar, source, rawText, isAnonymous) {
			super(registrar, source, rawText);
			this.isAnonymous = isAnonymous;
			this.embededInfo = parseEmbededRef(rawText, true);
		}
		toObject() {
			const root = super.toObject();
			if (this.label !== this.target) root.data = {
				label: this.label,
				target: this.target
			};
			if (this.isAnonymous) {
				if (!root.data) root.data = {};
				root.data.isAnonymous = true;
			}
			if (this.isAlias) {
				if (!root.data) root.data = {};
				root.data.isAlias = true;
			}
			if (this.isEmbeded) {
				if (!root.data) root.data = {};
				root.data.isEmbeded = true;
			}
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = {
				rawText: this.rawText,
				isAnonymous: this.isAnonymous
			};
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			return new RstHyperlinkRef(registrar, structuredClone(json.source), json.data.rawText, json.data.isAnonymous);
		}
		clone(registrar) {
			return new RstHyperlinkRef(registrar, structuredClone(this.source), this.rawText, this.isAnonymous);
		}
		get nodeType() {
			return "HyperlinkRef";
		}
		get textContent() {
			return this.label;
		}
		get rawTextContent() {
			return this.rawText;
		}
		get label() {
			return this.embededInfo.label;
		}
		get target() {
			return this.embededInfo.target;
		}
		get isAlias() {
			return this.embededInfo.isAlias;
		}
		get isEmbeded() {
			return this.embededInfo.isEmbeded;
		}
		toShortString() {
			let str = `${super.toShortString()} label:"${this.label}" target:"${this.target}"`;
			if (this.isAnonymous) str += ` isAnonymous:${this.isAnonymous}`;
			if (this.isAlias) str += ` isAlias:${this.isAlias}`;
			if (this.isEmbeded) str += ` isEmbeded:${this.isEmbeded}`;
			return str;
		}
	};
	//#endregion
	//#region src/RstNode/Inline/InlineInternalTarget.ts
	var RstInlineInternalTarget = class RstInlineInternalTarget extends RstText {
		static reviveRstNodeFromJson(registrar, json) {
			return new RstInlineInternalTarget(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstInlineInternalTarget(registrar, structuredClone(this.source), this.rawText);
		}
		get nodeType() {
			return "InlineInternalTarget";
		}
	};
	//#endregion
	//#region src/RstNode/Inline/InlineLiteral.ts
	var RstInlineLiteral = class RstInlineLiteral extends RstText {
		static reviveRstNodeFromJson(registrar, json) {
			return new RstInlineLiteral(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstInlineLiteral(registrar, structuredClone(this.source), this.rawText);
		}
		get nodeType() {
			return "InlineLiteral";
		}
		get textContent() {
			return this.rawText;
		}
		get rawTextContent() {
			return this.rawText;
		}
	};
	//#endregion
	//#region src/RstNode/Inline/InterpretedText.ts
	var interpretedTextRoleRe = /[a-zA-Z0-9](?:[a-zA-Z0-9]|[-_+:.]{0,1}[a-zA-Z0-9])*/;
	var RstInterpretedText = class RstInterpretedText extends RstText {
		role;
		constructor(registrar, source, rawText, role) {
			super(registrar, source, rawText);
			this.role = role;
		}
		toObject() {
			const root = super.toObject();
			root.data = { role: this.role };
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = {
				rawText: this.rawText,
				role: this.role
			};
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			return new RstInterpretedText(registrar, structuredClone(json.source), json.data.rawText, json.data.role);
		}
		clone(registrar) {
			return new RstInterpretedText(registrar, structuredClone(this.source), this.rawText, this.role);
		}
		get nodeType() {
			return "InterpretedText";
		}
		toShortString() {
			return `${super.toShortString()} role:"${this.role ?? "NULL"}"`;
		}
	};
	//#endregion
	//#region src/RstNode/Inline/StrongEmphasis.ts
	var RstStrongEmphasis = class RstStrongEmphasis extends RstText {
		static reviveRstNodeFromJson(registrar, json) {
			return new RstStrongEmphasis(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstStrongEmphasis(registrar, structuredClone(this.source), this.rawText);
		}
		get nodeType() {
			return "StrongEmphasis";
		}
	};
	//#endregion
	//#region src/RstNode/Inline/SubstitutionRef.ts
	var RstSubstitutionRef = class RstSubstitutionRef extends RstText {
		static reviveRstNodeFromJson(registrar, json) {
			return new RstSubstitutionRef(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstSubstitutionRef(registrar, structuredClone(this.source), this.rawText);
		}
		get nodeType() {
			return "SubstitutionRef";
		}
	};
	//#endregion
	//#region src/utils/isMatchingQuotationMarks.ts
	function isMatchingQuotationMarks(start, end) {
		if (!start) return false;
		if (!end) return false;
		switch (true) {
			case start === "'" && end === "'":
			case start === "\"" && end === "\"":
			case start === "<" && end === ">":
			case start === "(" && end === ")":
			case start === "[" && end === "]":
			case start === "{" && end === "}": return true;
		}
		return false;
	}
	//#endregion
	//#region src/RstNode/Block/Blockquote.ts
	var RstBlockquote = class RstBlockquote extends RstNode {
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstBlockquote(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstBlockquote(registrar, structuredClone(this.source), children);
		}
		get nodeType() {
			return "Blockquote";
		}
	};
	//#endregion
	//#region src/RstNode/Block/BlockquoteAttribution.ts
	var RstBlockquoteAttribution = class RstBlockquoteAttribution extends RstNode {
		textNodes;
		constructor(registrar, source, textNodes = []) {
			super(registrar, source, textNodes);
			this.textNodes = textNodes;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstTextFromJson(childJson));
			return new RstBlockquoteAttribution(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const children = this.textNodes.map((child) => child.clone(registrar));
			return new RstBlockquoteAttribution(registrar, structuredClone(this.source), children);
		}
		get nodeType() {
			return "BlockquoteAttribution";
		}
	};
	//#endregion
	//#region src/RstNode/Block/DoctestBlock.ts
	var RstDoctestBlock = class RstDoctestBlock extends RstNode {
		_rawText;
		constructor(registrar, source, rawText) {
			super(registrar, source);
			this._rawText = rawText;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { rawText: this._rawText };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			return new RstDoctestBlock(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstDoctestBlock(registrar, structuredClone(this.source), this._rawText);
		}
		get nodeType() {
			return "DoctestBlock";
		}
		get shouldExportPlainText() {
			return true;
		}
		get textContent() {
			return this._rawText;
		}
		get rawTextContent() {
			return this._rawText;
		}
	};
	//#endregion
	//#region src/RstNode/List/FieldListItem.ts
	var RstFieldListItem = class RstFieldListItem extends RstNode {
		name;
		body;
		constructor(registrar, source, name, body) {
			super(registrar, source, body);
			this.name = name;
			this.body = body;
		}
		toObject() {
			const root = super.toObject();
			root.data = {
				name: this.name.map((node) => node.toObject()),
				body: this.body.map((node) => node.toObject())
			};
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = {
				name: this.name.map((node) => node.toJSON()),
				body: this.body.map((node) => node.toJSON())
			};
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const name = json.data.name.map((childJson) => registrar.reviveRstTextFromJson(childJson));
			const body = json.data.body.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstFieldListItem(registrar, structuredClone(json.source), name, body);
		}
		clone(registrar) {
			const name = this.name.map((child) => child.clone(registrar));
			const body = this.body.map((child) => child.clone(registrar));
			return new RstFieldListItem(registrar, structuredClone(this.source), name, body);
		}
		get nodeType() {
			return "FieldListItem";
		}
		get shouldExportPlainText() {
			return false;
		}
		get shouldExportChildren() {
			return false;
		}
		get nameText() {
			return this.name.map((textNode) => textNode.textContent).join("");
		}
		get bodyText() {
			return this.body.map((bodyNode) => bodyNode.textContent).join("");
		}
		toString(depth = 0) {
			const selfTab = "  ".repeat(depth);
			let str = selfTab + `[${this.toShortString()}] (${this.lineNums})\n`;
			str += selfTab + "  (Name)\n";
			for (const node of this.name) str += node.toString(depth + 2);
			str += selfTab + "  (Body)\n";
			for (const node of this.body) str += node.toString(depth + 2);
			return str;
		}
	};
	//#endregion
	//#region src/RstNode/List/FieldList.ts
	var RstFieldList = class RstFieldList extends RstNode {
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstFieldList(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const clonedChildren = this.children.map((child) => child.clone(registrar));
			return new RstFieldList(registrar, structuredClone(this.source), clonedChildren);
		}
		get nodeType() {
			return "FieldList";
		}
		hasField(fieldName) {
			return this.getField(fieldName) !== null;
		}
		getField(fieldName) {
			for (const child of this.children) {
				if (!(child instanceof RstFieldListItem)) continue;
				if (child.nameText === fieldName) return child.bodyText;
			}
			return null;
		}
		toMapString() {
			const lines = new Array();
			for (const child of this.children) {
				if (!(child instanceof RstFieldListItem)) continue;
				lines.push(`"${child.nameText}":"${child.bodyText}"`);
			}
			return lines.join("\n");
		}
	};
	//#endregion
	//#region src/RstNode/Block/Document.ts
	var RstDocument = class RstDocument extends RstNode {
		docMeta;
		constructor(registrar, source, children = [], docMeta) {
			super(registrar, source, children);
			this.docMeta = docMeta;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { docMeta: this.docMeta?.toJSON() ?? null };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const docMeta = json.data.docMeta ? RstFieldList.reviveRstNodeFromJson(registrar, json.data.docMeta) : null;
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstDocument(registrar, structuredClone(json.source), children, docMeta);
		}
		clone(registrar) {
			const docMeta = this.docMeta?.clone(registrar) ?? null;
			const children = this.children.map((child) => child.clone(registrar));
			return new RstDocument(registrar, structuredClone(this.source), children, docMeta);
		}
		get nodeType() {
			return "Document";
		}
		get shouldExportPlainText() {
			return false;
		}
		toString(depth = 0) {
			const selfTab = "  ".repeat(depth);
			let str = selfTab + `[${this.toShortString()}] (${this.lineNums})\n`;
			if (this.docMeta) {
				str += selfTab + "  (Meta)\n";
				str += this.docMeta.toString(depth + 2);
			}
			if (this.children.length > 0) {
				str += selfTab + "  (Children)\n";
				for (const child of this.children) str += child.toString(depth + 2);
			}
			return str;
		}
	};
	//#endregion
	//#region src/RstNode/Block/LineBlock.ts
	var RstLineBlock = class RstLineBlock extends RstNode {
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstLineBlock(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstLineBlock(registrar, structuredClone(this.source), children);
		}
		get nodeType() {
			return "LineBlock";
		}
	};
	var RstLineBlockLine = class RstLineBlockLine extends RstNode {
		textNodes;
		constructor(registrar, source, textNodes = []) {
			super(registrar, source, textNodes);
			this.textNodes = textNodes;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstTextFromJson(childJson));
			return new RstLineBlockLine(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const children = this.textNodes.map((child) => child.clone(registrar));
			return new RstLineBlockLine(registrar, structuredClone(this.source), children);
		}
		get nodeType() {
			return "LineBlockLine";
		}
	};
	//#endregion
	//#region src/RstNode/Block/LiteralBlock.ts
	var RstLiteralBlock = class RstLiteralBlock extends RstNode {
		_rawText;
		constructor(registrar, source, rawText) {
			super(registrar, source);
			this._rawText = rawText;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { rawText: this._rawText };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			return new RstLiteralBlock(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstLiteralBlock(registrar, structuredClone(this.source), this._rawText);
		}
		get nodeType() {
			return "LiteralBlock";
		}
		get shouldExportPlainText() {
			return true;
		}
		get textContent() {
			return this._rawText;
		}
		get rawTextContent() {
			return this._rawText;
		}
	};
	//#endregion
	//#region src/utils/convertUnicode.ts
	var hexReStr = "[a-fA-F0-9]+";
	var unicodeReStr = [
		`0x(?<hex>${hexReStr})`,
		`\\\\x(?<hexSlashX>${hexReStr})`,
		`U\\+(?<hexUpperU>${hexReStr})`,
		`u(?<hexLowerU>${hexReStr})`,
		`\\\\u(?<hexSlashU>${hexReStr})`,
		"(?<decimal>\\d)"
	].join("|");
	function convertUnicode(inputStr) {
		let outputStr = "";
		let consumedIdx = 0;
		const unicodeRe = new RegExp(unicodeReStr, "g");
		while (consumedIdx < inputStr.length) {
			const unicodeMatch = unicodeRe.exec(inputStr);
			if (!unicodeMatch) break;
			const precedingTextLen = unicodeMatch.index - consumedIdx;
			if (precedingTextLen > 0) {
				const precedingText = inputStr.substring(consumedIdx, consumedIdx + precedingTextLen);
				outputStr += precedingText;
				consumedIdx += precedingText.length;
			}
			const decimal = unicodeMatch.groups?.decimal;
			const hex = unicodeMatch.groups?.hex ?? unicodeMatch.groups?.hexSlashX ?? unicodeMatch.groups?.hexUpperU ?? unicodeMatch.groups?.hexLowerU ?? unicodeMatch.groups?.hexSlashU;
			if (decimal !== void 0) outputStr += String.fromCharCode(parseInt(decimal, 10));
			else if (hex !== void 0) outputStr += String.fromCharCode(parseInt(hex, 16));
			else throw new Error("Failed to convertUnicode");
			consumedIdx += unicodeMatch[0].length;
		}
		if (consumedIdx < inputStr.length) {
			const remainderText = inputStr.substring(consumedIdx);
			outputStr += remainderText;
		}
		return outputStr;
	}
	//#endregion
	//#region src/RstNode/ExplicitMarkup/Directive.ts
	var RstDirective = class RstDirective extends RstNode {
		_rawDirective;
		_isInvisibleContent;
		_initContent;
		_config;
		_rawBodyText;
		constructor(registrar, source, children = [], rawDirective, isInvisibleContent, initContent, config, rawBodyText) {
			super(registrar, source, children);
			this._rawDirective = rawDirective;
			this._isInvisibleContent = isInvisibleContent;
			this._initContent = initContent;
			this._config = config;
			this._rawBodyText = rawBodyText;
		}
		toObject() {
			const root = super.toObject();
			root.data = { directive: this.directive };
			if (this._isInvisibleContent) root.data.isInvisibleContent = this._isInvisibleContent;
			if (this.initContent.length > 0) root.data.initContent = this.initContent.map((node) => node.toObject());
			if (this.config) root.data.config = this.config.toObject();
			if (this.rawBodyText) root.data.rawBodyText = this.rawBodyText;
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = {
				rawDirective: this._rawDirective,
				isInvisibleContent: this._isInvisibleContent,
				initContent: this.initContent.map((node) => node.toJSON()),
				config: this.config?.toJSON() ?? null,
				rawBodyText: this.rawBodyText
			};
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const initContent = json.data.initContent.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			const config = json.data.config ? RstFieldList.reviveRstNodeFromJson(registrar, json.data.config) : null;
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstDirective(registrar, structuredClone(json.source), children, json.data.rawDirective, json.data.isInvisibleContent, initContent, config, json.data.rawBodyText);
		}
		clone(registrar) {
			const initContent = this.initContent.map((child) => child.clone(registrar));
			const config = this.config?.clone(registrar) ?? null;
			const children = this.children.map((child) => child.clone(registrar));
			return new RstDirective(registrar, structuredClone(this.source), children, this._rawDirective, this._isInvisibleContent, initContent, config, this._rawBodyText);
		}
		get nodeType() {
			return "Directive";
		}
		get willRenderVisibleContent() {
			return !this._isInvisibleContent;
		}
		get directive() {
			return removeEscapeChar(this._rawDirective);
		}
		get initContent() {
			return this._initContent;
		}
		get initContentText() {
			return this._initContent.map((child) => child.textContent).join();
		}
		get config() {
			return this._config;
		}
		get rawBodyText() {
			return this._rawBodyText ?? "";
		}
		get shouldExportPlainText() {
			return false;
		}
		toShortString() {
			let str = `${super.toShortString()} directive:"${this.directive}" initContentText:"${this.initContentText}"`;
			if (this._isInvisibleContent) str += ` isInvisibleContent:${this._isInvisibleContent}`;
			return str;
		}
		toString(depth = 0) {
			const selfTab = "  ".repeat(depth);
			let str = selfTab + `[${this.toShortString()}] (${this.lineNums})\n`;
			if (this.config) {
				str += selfTab + "  (Options)\n";
				str += this.config.toString(depth + 2);
			}
			if (this.children.length > 0) {
				str += selfTab + "  (Children)\n";
				for (const child of this.children) str += child.toString(depth + 2);
			}
			if (this._rawBodyText) {
				str += selfTab + "  (RawBodyText)\n";
				for (const line of this._rawBodyText.split("\n")) str += selfTab + `    "${line}"\n`;
			}
			return str;
		}
	};
	//#endregion
	//#region src/Parser/Resolver/SubstitutionResolver.ts
	var SubstitutionResolver = class {
		_substitutionDefs;
		_substitutionDefsBackup;
		constructor(substitutionDefs) {
			this._substitutionDefs = new Map(substitutionDefs.map((def) => [def.needle, def]));
			this._substitutionDefsBackup = new Map(substitutionDefs.map((def) => [def.needle.toLowerCase(), def]));
		}
		resolveSubstitution(generatorState, substitutionRef) {
			const def = this._substitutionDefs.get(substitutionRef.textContent) ?? this._substitutionDefsBackup.get(substitutionRef.textContent);
			if (!def) throw new RstGeneratorError(generatorState, substitutionRef, "Failed to resolveSubstitution");
			return def;
		}
	};
	//#endregion
	//#region src/Parser/Resolver/HtmlAttrResolver.ts
	var HtmlAttrResolver = class {
		_idCounter = 0;
		_htmlIds = /* @__PURE__ */ new Set();
		_nodesWithId = /* @__PURE__ */ new Map();
		_nodesWithClass = /* @__PURE__ */ new Map();
		hasForcedHtmlClass(node) {
			if (node instanceof RstDocument) return false;
			const nodeNeedsClass = this._nodesWithClass.has(node);
			const nodeDescendantNeedsClass = node.hasChild((child) => this._nodesWithClass.has(child));
			return nodeNeedsClass || nodeDescendantNeedsClass;
		}
		getNodeHtmlId(node) {
			return this._nodesWithId.get(node) ?? null;
		}
		getNodeHtmlClasses(node) {
			return this._nodesWithClass.get(node)?.map((directive) => directive.initContentText).toSorted() ?? [];
		}
		registerNodeAsLinkable(node, name) {
			const existingName = this._nodesWithId.get(node);
			if (existingName) return existingName;
			const htmlId = this.getNextAvailableHtmlId(name);
			this._htmlIds.add(htmlId);
			this._nodesWithId.set(node, htmlId);
			return htmlId;
		}
		registerNodeWithClass(targetNode, directiveNode) {
			if (!this._nodesWithClass.has(targetNode)) this._nodesWithClass.set(targetNode, []);
			this._nodesWithClass.get(targetNode)?.push(directiveNode);
		}
		getNextAvailableHtmlId(simpleName) {
			let candidateName = sanitizeSimpleName(simpleName);
			while (true) {
				if (!this._htmlIds.has(candidateName)) return candidateName;
				this._idCounter += 1;
				candidateName = sanitizeSimpleName(`id${this._idCounter}`);
			}
		}
	};
	//#endregion
	//#region src/Generator/FilePathWithoutRst.ts
	function getFilePathWithoutRst(filePath) {
		return /^(?<pathWithoutExt>.+?)(?:\.rst)?$/.exec(filePath)?.groups?.pathWithoutExt ?? filePath;
	}
	//#endregion
	//#region src/RstNode/Block/Section.ts
	var RstSection = class RstSection extends RstNode {
		textNodes;
		level;
		constructor(registrar, source, textNodes = [], level) {
			super(registrar, source, textNodes);
			this.textNodes = textNodes;
			this.level = level;
		}
		toObject() {
			const root = super.toObject();
			root.data = { level: this.level };
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { level: this.level };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstTextFromJson(childJson));
			return new RstSection(registrar, structuredClone(json.source), children, json.data.level);
		}
		clone(registrar) {
			const children = this.textNodes.map((child) => child.clone(registrar));
			return new RstSection(registrar, structuredClone(this.source), children, this.level);
		}
		get nodeType() {
			return "Section";
		}
		toShortString() {
			return `${super.toShortString()} level:${this.level}`;
		}
	};
	//#endregion
	//#region src/Generator/HtmlAttributeStore.ts
	var HtmlAttributeStore = class {
		_store = /* @__PURE__ */ new Map();
		constructor(initValues = {}) {
			for (const [key, value] of Object.entries(initValues)) this.set(key, value);
		}
		has(key) {
			return this._store.has(key);
		}
		set(key, value) {
			if (!value) return;
			this._store.set(key, [value]);
		}
		get(key) {
			return (this._store.get(key) ?? []).join(" ").trim();
		}
		append(key, value) {
			if (!value) return;
			let storedValues = this._store.get(key);
			if (!storedValues) {
				storedValues = [];
				this._store.set(key, storedValues);
			}
			storedValues.push(value);
		}
		appendAll(key, values) {
			let storedValues = this._store.get(key);
			if (!storedValues) {
				storedValues = [];
				this._store.set(key, storedValues);
			}
			for (const value of values) storedValues.push(value);
		}
		toString() {
			if (this._store.size === 0) return "";
			return " " + [...this._store.entries()].sort((a, b) => {
				if (a[0] === "src") return -1;
				else if (b[0] === "src") return 1;
				if (a[0] === "id") return -1;
				else if (b[0] === "id") return 1;
				return a[0].localeCompare(b[0]);
			}).map(([key, values]) => `${key}="${values.join(" ").trim()}"`).join(" ");
		}
	};
	//#endregion
	//#region src/utils/sha1.ts
	var leftRotate = (val, bits) => val << bits | val >>> 32 - bits;
	var initH0 = 1732584193;
	var initH1 = 4023233417;
	var initH2 = 2562383102;
	var initH3 = 271733878;
	var initH4 = 3285377520;
	function sha1(input) {
		const inputBuffer = new TextEncoder().encode(input);
		if (inputBuffer.byteLength > Number.MAX_SAFE_INTEGER) throw new Error("Input too long");
		const inputLenBits = inputBuffer.byteLength * 8;
		const bufferSizeBytes = ((inputLenBits + 8) % 512 > 448 ? inputLenBits + (512 - inputLenBits % 512) + 512 : inputLenBits + (512 - inputLenBits % 512)) / 8;
		const buffer = new Uint8Array(bufferSizeBytes);
		buffer.set(inputBuffer);
		buffer.set([128], inputBuffer.byteLength);
		buffer.set(convertNumToUint8Array(inputLenBits), bufferSizeBytes - 8);
		let h0 = initH0 | 0;
		let h1 = initH1 | 0;
		let h2 = initH2 | 0;
		let h3 = initH3 | 0;
		let h4 = initH4 | 0;
		for (let chunkOffsetBytes = 0; chunkOffsetBytes < bufferSizeBytes; chunkOffsetBytes += 64) {
			const w = new Array(80);
			for (let i = 0; i < 16; i++) w[i] = 0 | buffer[chunkOffsetBytes + i * 4 + 0] << 24 | buffer[chunkOffsetBytes + i * 4 + 1] << 16 | buffer[chunkOffsetBytes + i * 4 + 2] << 8 | buffer[chunkOffsetBytes + i * 4 + 3] << 0;
			for (let i = 16; i < 80; i++) w[i] = leftRotate(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
			let a = h0 | 0;
			let b = h1 | 0;
			let c = h2 | 0;
			let d = h3 | 0;
			let e = h4 | 0;
			for (let i = 0; i < 80; i++) {
				let f;
				let k;
				if (0 <= i && i < 20) {
					f = b & c | ~b & d;
					k = 1518500249;
				} else if (20 <= i && i < 40) {
					f = b ^ c ^ d;
					k = 1859775393;
				} else if (40 <= i && i < 60) {
					f = b & c | b & d | c & d;
					k = 2400959708;
				} else {
					f = b ^ c ^ d;
					k = 3395469782;
				}
				const temp = leftRotate(a, 5) + f + e + k + w[i];
				e = d;
				d = c;
				c = leftRotate(b, 30);
				b = a;
				a = temp;
			}
			h0 = h0 + a | 0;
			h1 = h1 + b | 0;
			h2 = h2 + c | 0;
			h3 = h3 + d | 0;
			h4 = h4 + e | 0;
		}
		const outputBuffer = Buffer.alloc(20);
		outputBuffer.writeInt32BE(h0, 0);
		outputBuffer.writeInt32BE(h1, 4);
		outputBuffer.writeInt32BE(h2, 8);
		outputBuffer.writeInt32BE(h3, 12);
		outputBuffer.writeInt32BE(h4, 16);
		return outputBuffer.toString("hex");
	}
	function convertNumToUint8Array(val) {
		const buffer = /* @__PURE__ */ new ArrayBuffer(8);
		const dataView = new DataView(buffer);
		const low = val | 0;
		const high = (val - low) / Math.pow(2, 32);
		dataView.setUint32(4, low, false);
		dataView.setUint32(0, high, false);
		return new Uint8Array(buffer);
	}
	//#endregion
	//#region src/RstNode/ExplicitMarkup/CitationDef.ts
	var RstCitationDef = class RstCitationDef extends RstNode {
		_rawLabel;
		constructor(registrar, source, children = [], rawLabel) {
			super(registrar, source, children);
			this._rawLabel = rawLabel;
		}
		toObject() {
			const root = super.toObject();
			root.data = { label: this.label };
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { rawLabel: this._rawLabel };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstCitationDef(registrar, structuredClone(json.source), children, json.data.rawLabel);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstCitationDef(registrar, structuredClone(this.source), children, this._rawLabel);
		}
		get nodeType() {
			return "CitationDef";
		}
		get label() {
			return removeEscapeChar(this._rawLabel);
		}
		toShortString() {
			return `${super.toShortString()} label:"${this.label}"`;
		}
		isTargetedByCitationRef(citationRef) {
			return this.label === citationRef.textContent;
		}
	};
	//#endregion
	//#region src/RstNode/ExplicitMarkup/FootnoteDef.ts
	var RstFootnoteDef = class RstFootnoteDef extends RstNode {
		_rawLabel;
		constructor(registrar, source, children = [], rawLabel) {
			super(registrar, source, children);
			this._rawLabel = rawLabel;
		}
		toObject() {
			const root = super.toObject();
			root.data = { label: this.label };
			if (this.isManualLabelNum) root.data.isManualLabelNum = true;
			if (this.isAutoSymbol) root.data.isAutoSymbol = true;
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { rawLabel: this._rawLabel };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstFootnoteDef(registrar, structuredClone(json.source), children, json.data.rawLabel);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstFootnoteDef(registrar, structuredClone(this.source), children, this._rawLabel);
		}
		get nodeType() {
			return "FootnoteDef";
		}
		get label() {
			return removeEscapeChar(this._rawLabel);
		}
		toShortString() {
			return `${super.toShortString()} label:"${this.label}"`;
		}
		get isManualLabelNum() {
			return /^[1-9]\d*$/.test(this.label);
		}
		get isAutoSymbol() {
			return this.label === "*";
		}
		isTargetedByFootnoteRef(footnoteRef) {
			if (footnoteRef.textContent === this.label) return true;
			if (footnoteRef.textContent.startsWith("#") && this.label === "#") return true;
			return false;
		}
	};
	//#endregion
	//#region src/RstNode/ExplicitMarkup/HyperlinkTarget.ts
	var RstHyperlinkTarget = class RstHyperlinkTarget extends RstNode {
		_rawLabel;
		_rawTarget;
		constructor(registrar, source, rawLabel, rawTarget) {
			super(registrar, source);
			this._rawLabel = rawLabel;
			this._rawTarget = rawTarget;
		}
		toObject() {
			const root = super.toObject();
			if (this.label !== this.target) root.data = {
				label: this.label,
				target: this.target
			};
			if (this.isAnonymous) {
				if (!root.data) root.data = {};
				root.data.isAnonymous = true;
			}
			if (this.isAlias) {
				if (!root.data) root.data = {};
				root.data.isAlias = true;
			}
			if (this.isTargetingNextNode) {
				if (!root.data) root.data = {};
				root.data.isTargetingNextNode = true;
			}
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = {
				rawLabel: this._rawLabel,
				rawTarget: this._rawTarget
			};
			return root;
		}
		equals(other) {
			if (!(other instanceof RstHyperlinkTarget)) return false;
			return this._rawLabel === other._rawLabel && this._rawTarget === other._rawTarget;
		}
		static reviveRstNodeFromJson(registrar, json) {
			return new RstHyperlinkTarget(registrar, structuredClone(json.source), json.data.rawLabel, json.data.rawTarget);
		}
		clone(registrar) {
			return new RstHyperlinkTarget(registrar, structuredClone(this.source), this._rawLabel, this._rawTarget);
		}
		get nodeType() {
			return "HyperlinkTarget";
		}
		get willRenderVisibleContent() {
			return false;
		}
		get label() {
			return removeEscapeChar(this._rawLabel);
		}
		get target() {
			return removeEscapeChar(this._rawTarget, true);
		}
		get isAnonymous() {
			return this._rawLabel === "_";
		}
		get isAlias() {
			const isUrl = new RegExp(`^${urlRe.source}$`).test(this.target);
			const isEmail = new RegExp(`^${emailRe.source}$`).test(this.target);
			if (isUrl || isEmail) return false;
			return this._rawTarget.endsWith("_") && !this._rawTarget.endsWith("\\_");
		}
		get isTargetingNextNode() {
			return this._rawTarget.length === 0;
		}
		toShortString() {
			let str = `${super.toShortString()} label:"${this.label}" target:"${this.target}"`;
			if (this.isAnonymous) str += ` isAnonymous:${this.isAnonymous}`;
			if (this.isAlias) str += ` isAlias:${this.isAlias}`;
			if (this.isTargetingNextNode) str += ` isTargetingNextNode:${this.isTargetingNextNode}`;
			return str;
		}
	};
	//#endregion
	//#region src/utils/trimCommonIndent.ts
	function trimCommonIndent(input) {
		let lines = input.split("\n");
		lines = lines.map((line) => line.trimEnd());
		lines = trimArray(lines);
		let lowestCommonIndent = Number.MAX_SAFE_INTEGER;
		for (const line of lines) {
			if (!line) continue;
			const indentSize = line.search(/\S|$/) ?? 0;
			lowestCommonIndent = Math.min(lowestCommonIndent, indentSize);
		}
		return lines.map((line) => line.substring(lowestCommonIndent)).join("\n");
	}
	function trimArray(lines) {
		let startIdx = 0;
		while (!lines[startIdx] && startIdx < lines.length) startIdx += 1;
		let endIdx = lines.length - 1;
		while (!lines[endIdx] && endIdx >= 0) endIdx -= 1;
		return lines.slice(startIdx, endIdx + 1);
	}
	//#endregion
	//#region src/Parser/Resolver/SimpleNameResolver.ts
	/**
	* Caches data that need to be filled after parsing
	*
	* Data in this container class is consumed by RstGeneratorState
	*/
	var SimpleNameResolver = class {
		_compiler;
		_htmlAttrResolver;
		_root;
		_nodesLinkableFromOutside = /* @__PURE__ */ new Map();
		_explicitSimpleNames = /* @__PURE__ */ new Map();
		_explicitNodes = /* @__PURE__ */ new Map();
		_implicitSimpleNames = /* @__PURE__ */ new Map();
		_implicitNodes = /* @__PURE__ */ new Map();
		_footnoteDefToLabelNum = /* @__PURE__ */ new Map();
		_footnoteDefToSymNum = /* @__PURE__ */ new Map();
		_footnoteDefBacklinks = /* @__PURE__ */ new Map();
		_footnoteRefToDef = /* @__PURE__ */ new Map();
		_citationDefBacklinks = /* @__PURE__ */ new Map();
		_citationRefToDef = /* @__PURE__ */ new Map();
		_anonymousHyperlinkRefToTarget = /* @__PURE__ */ new Map();
		constructor(compiler, htmlAttrResolver, root) {
			this._compiler = compiler;
			this._htmlAttrResolver = htmlAttrResolver;
			this._root = root;
			this.processSections();
			this.processFootnotes();
			this.processCitations();
			this.processHyperlinks();
		}
		get nodesLinkableFromOutside() {
			return this._nodesLinkableFromOutside;
		}
		get footnoteDefToLabelNum() {
			return this._footnoteDefToLabelNum;
		}
		get footnoteDefToSymNum() {
			return this._footnoteDefToSymNum;
		}
		get footnoteDefBacklinks() {
			return this._footnoteDefBacklinks;
		}
		get footnoteRefToDef() {
			return this._footnoteRefToDef;
		}
		get citationDefBacklinks() {
			return this._citationDefBacklinks;
		}
		get citationRefToDef() {
			return this._citationRefToDef;
		}
		get anonymousHyperlinkRefToTarget() {
			return this._anonymousHyperlinkRefToTarget;
		}
		getSimpleName(node) {
			for (const plugin of this._compiler.plugins) {
				const simpleName = plugin.getSimpleName?.(node);
				if (simpleName) return simpleName;
			}
			const simpleName = this._explicitNodes.get(node) ?? this._implicitNodes.get(node);
			if (!simpleName) throw new Error(`Failed to getSimpleName for [${node.toShortString()}]`);
			return simpleName;
		}
		getSimpleNameCandidate(node, forceUnique = false) {
			let simpleName = (() => {
				if (node instanceof RstSection) return normalizeSimpleName(node.textContent);
				if (node instanceof RstFootnoteDef) {
					const autoNumLabel = /^#(?<autoNumLabel>.+)$/.exec(node.label)?.groups?.autoNumLabel;
					if (autoNumLabel) return normalizeSimpleName(autoNumLabel);
					const labelNum = this._footnoteDefToLabelNum.get(node);
					if (labelNum) return normalizeSimpleName(`${node.nodeType}-${labelNum}`);
					throw new Error(`Failed to getSimpleNameCandidate for [${node.toShortString()}]`);
				}
				if (node instanceof RstCitationDef) return normalizeSimpleName(node.label);
				if (node instanceof RstHyperlinkTarget) return node.isAnonymous ? normalizeSimpleName(`anonymous-${node.nodeType}-${node.nthOfType}`) : normalizeSimpleName(node.label);
				if (node instanceof RstInlineInternalTarget) return normalizeSimpleName(node.textContent);
				return normalizeSimpleName(`${node.nodeType}-${node.nthOfType}`);
			})();
			if (forceUnique) {
				let counter = 1;
				while (this._explicitSimpleNames.has(simpleName) || this._implicitSimpleNames.has(simpleName)) {
					simpleName = normalizeSimpleName(`${simpleName}-${counter}`);
					counter += 1;
				}
			}
			return simpleName;
		}
		registerExplicitNode(node, simpleName) {
			const existingTargetedNode = this._explicitSimpleNames.get(simpleName);
			if (existingTargetedNode && !existingTargetedNode.equals(node)) throw new Error(trimCommonIndent(`
                SimpleName:"${simpleName}" already exists
                    new: [${node.toShortString()}] (${node.lineNums})
                    old: [${existingTargetedNode.toShortString()}] (${existingTargetedNode.lineNums})
            `));
			this._explicitSimpleNames.set(simpleName, node);
			this._explicitNodes.set(node, simpleName);
		}
		registerImplicitNode(node, simpleName) {
			this._implicitSimpleNames.set(simpleName, node);
			this._implicitNodes.set(node, simpleName);
		}
		registerNodeAsLinkable(node, simpleName, linkableFromOutside = true) {
			this._htmlAttrResolver.registerNodeAsLinkable(node, simpleName);
			if (linkableFromOutside) {
				const existingTargetedNode = this._nodesLinkableFromOutside.get(simpleName);
				if (existingTargetedNode && this._explicitNodes.has(existingTargetedNode)) throw new Error(trimCommonIndent(`
                    SimpleName:"${simpleName}" already exists
                        new: [${node.toShortString()}] (${node.lineNums})
                        old: [${existingTargetedNode.toShortString()}] (${existingTargetedNode.lineNums})
                `));
				this._nodesLinkableFromOutside.set(simpleName, node);
			}
		}
		processSections() {
			const sections = this._root.findAllChildren("Section");
			for (const section of sections) {
				const simpleName = this.getSimpleNameCandidate(section, true);
				this.registerImplicitNode(section, simpleName);
				this.registerNodeAsLinkable(section, simpleName);
			}
		}
		processFootnotes() {
			const footnoteDefs = this._root.findAllChildren("FootnoteDef");
			const footnoteRefs = this._root.findAllChildren("FootnoteRef");
			const registerAutoLabelNums = () => {
				const usedLabelNums = /* @__PURE__ */ new Set();
				let autoLabelNumCounter = 1;
				const getNextLabelNum = () => {
					while (usedLabelNums.has(autoLabelNumCounter)) autoLabelNumCounter++;
					return autoLabelNumCounter;
				};
				for (const footnoteDef of footnoteDefs) {
					if (!footnoteDef.isManualLabelNum) continue;
					const labelNum = parseInt(footnoteDef.label);
					this._footnoteDefToLabelNum.set(footnoteDef, labelNum);
					usedLabelNums.add(labelNum);
				}
				for (const footnoteDef of footnoteDefs) {
					if (footnoteDef.isManualLabelNum) continue;
					const labelNum = getNextLabelNum();
					this._footnoteDefToLabelNum.set(footnoteDef, labelNum);
					usedLabelNums.add(labelNum);
				}
			};
			const registerAutoSymbols = () => {
				let autoSymbolCounter = 1;
				for (const footnoteDef of footnoteDefs) {
					if (!footnoteDef.isAutoSymbol) continue;
					const symNum = autoSymbolCounter++;
					this._footnoteDefToSymNum.set(footnoteDef, symNum);
				}
			};
			const registerBacklinks = () => {
				const usedIdices = /* @__PURE__ */ new Set();
				const findFootnoteDef = (footnoteRef) => {
					for (const [idx, footnoteDef] of footnoteDefs.entries()) {
						if (footnoteDef.label === "#" && usedIdices.has(idx)) continue;
						if (!footnoteDef.isTargetedByFootnoteRef(footnoteRef)) continue;
						usedIdices.add(idx);
						return footnoteDef;
					}
					return null;
				};
				for (const footnoteDef of footnoteDefs) this._footnoteDefBacklinks.set(footnoteDef, []);
				for (const footnoteRef of footnoteRefs) {
					const footnoteDef = findFootnoteDef(footnoteRef);
					if (!footnoteDef) {
						this._compiler.notifyWarning(`Failed get footnoteDef for [${footnoteRef.toShortString()}]`);
						return;
					}
					this._footnoteRefToDef.set(footnoteRef, footnoteDef);
					this._footnoteDefBacklinks.get(footnoteDef)?.push(footnoteRef);
				}
			};
			const registerFootnotes = () => {
				for (const node of [...footnoteDefs, ...footnoteRefs]) {
					const simpleName = this.getSimpleNameCandidate(node, true);
					this.registerImplicitNode(node, simpleName);
					this.registerNodeAsLinkable(node, simpleName, false);
				}
			};
			registerAutoLabelNums();
			registerAutoSymbols();
			registerBacklinks();
			registerFootnotes();
		}
		processCitations() {
			const citationDefs = this._root.findAllChildren("CitationDef");
			const citationRefs = this._root.findAllChildren("CitationRef");
			const registerCitationBacklinks = () => {
				for (const citationDef of citationDefs) this._citationDefBacklinks.set(citationDef, []);
				for (const citationRef of citationRefs) {
					const citationDef = citationDefs.find((citationDef) => citationDef.isTargetedByCitationRef(citationRef));
					if (!citationDef) {
						this._compiler.notifyWarning(`Failed get citationDef for [${citationRef.toShortString()}]`);
						return;
					}
					this._citationRefToDef.set(citationRef, citationDef);
					this._citationDefBacklinks.get(citationDef)?.push(citationRef);
				}
			};
			const registerCitations = () => {
				for (const node of [...citationDefs, ...citationRefs]) {
					const simpleName = this.getSimpleNameCandidate(node, true);
					this.registerImplicitNode(node, simpleName);
					this.registerNodeAsLinkable(node, simpleName, false);
				}
			};
			registerCitationBacklinks();
			registerCitations();
		}
		resolveSimpleName(simpleName) {
			return this._explicitSimpleNames.get(simpleName) ?? this._implicitSimpleNames.get(simpleName) ?? null;
		}
		resolveIndirectHyperlinkTarget(hyperlinkTarget) {
			if (!hyperlinkTarget.isTargetingNextNode) return null;
			let currNode = hyperlinkTarget;
			while (true) {
				currNode = currNode?.getNextNodeInTree() ?? null;
				if (!currNode) return null;
				if (currNode instanceof RstHyperlinkTarget && !currNode.isTargetingNextNode) return currNode;
				if (!(currNode instanceof RstHyperlinkTarget) && currNode.willRenderVisibleContent) return currNode;
			}
		}
		processHyperlinks() {
			const hyperlinkTargets = this._root.findAllChildren("HyperlinkTarget");
			const inlineInternalTargets = this._root.findAllChildren("InlineInternalTarget");
			const hyperlinkRefs = this._root.findAllChildren("HyperlinkRef");
			const registerHyperlinkTargets = () => {
				for (const hyperlinkTarget of hyperlinkTargets) {
					const simpleName = this.getSimpleNameCandidate(hyperlinkTarget);
					this.registerExplicitNode(hyperlinkTarget, simpleName);
					const indirectTarget = this.resolveIndirectHyperlinkTarget(hyperlinkTarget);
					if (indirectTarget) this.registerNodeAsLinkable(indirectTarget, simpleName);
				}
			};
			const registerInlineInternalTargets = () => {
				for (const inlineTarget of inlineInternalTargets) {
					const simpleName = this.getSimpleNameCandidate(inlineTarget);
					this.registerExplicitNode(inlineTarget, simpleName);
					this.registerNodeAsLinkable(inlineTarget, simpleName);
				}
			};
			const registerLinkableHyperlinkRefs = () => {
				for (const hyperlinkRef of hyperlinkRefs) {
					if (!hyperlinkRef.isEmbeded) continue;
					if (hyperlinkRef.label === hyperlinkRef.target) continue;
					const candidateSimpleName = normalizeSimpleName(hyperlinkRef.label);
					if (this._explicitSimpleNames.has(candidateSimpleName) || this._implicitSimpleNames.has(candidateSimpleName)) continue;
					this.registerImplicitNode(hyperlinkRef, candidateSimpleName);
				}
			};
			const registerAnonymousHyperlinkRefs = () => {
				const anonymousRefs = hyperlinkRefs.filter((ref) => ref.isAnonymous);
				const anonymousTargets = hyperlinkTargets.filter((target) => target.isAnonymous);
				for (let i = 0; i < anonymousRefs.length && i < anonymousTargets.length; i++) {
					const ref = anonymousRefs[i];
					const target = anonymousTargets[i];
					this._anonymousHyperlinkRefToTarget.set(ref, target);
				}
			};
			registerHyperlinkTargets();
			registerInlineInternalTargets();
			registerLinkableHyperlinkRefs();
			registerAnonymousHyperlinkRefs();
		}
	};
	//#endregion
	//#region src/utils/getAutoFootnoteSymbol.ts
	/**
	* Assume 1-based counting
	*   1 = *
	*   2 = &dagger;
	*   3 = &Dagger;
	*  10 = &clubs;
	*  11 = ** (repeat 2 times)
	*/
	function getAutoFootnoteSymbol(symNum) {
		if (symNum < 1) throw new Error("symNum must be >= 1");
		const charId = (symNum - 1) % 10;
		const multiple = Math.floor((symNum - 1) / 10) + 1;
		return (() => {
			switch (charId) {
				case 0: return "*";
				case 1: return "&dagger;";
				case 2: return "&Dagger;";
				case 3: return "&sect;";
				case 4: return "&para;";
				case 5: return "#";
				case 6: return "&spades;";
				case 7: return "&hearts;";
				case 8: return "&diams;";
				case 9: return "&clubs;";
			}
			throw new Error(`Invalid charId:${charId}`);
		})().repeat(multiple);
	}
	//#endregion
	//#region src/utils/path.ts
	function getPathDirname(path) {
		if (path.length === 0) return ".";
		const isAbsolute = path.at(0) === "/";
		let dirnameSlashIdx = null;
		let sawNonPathSeparator = false;
		for (let i = path.length - 1; i >= 1; i--) {
			if (path.charAt(i) !== "/") {
				sawNonPathSeparator = true;
				continue;
			}
			if (sawNonPathSeparator) {
				dirnameSlashIdx = i;
				break;
			}
		}
		if (dirnameSlashIdx === null) return isAbsolute ? "/" : ".";
		if (isAbsolute && dirnameSlashIdx === 1) return "//";
		return path.slice(0, dirnameSlashIdx);
	}
	function joinFilePath(...args) {
		let joined = "";
		for (const arg of args) {
			if (!arg) continue;
			if (joined.length === 0) joined = arg;
			else joined += `/${arg}`;
		}
		return normalizeFilePath(joined);
	}
	function resolveFilePath(...args) {
		let resolvedPath = "";
		let lastFragmentWasAbsolute = false;
		for (let i = args.length - 1; i >= 0 && !lastFragmentWasAbsolute; i--) {
			const currPathFragment = args[i];
			if (!currPathFragment) continue;
			if (resolvedPath.length === 0) resolvedPath = currPathFragment;
			else resolvedPath = currPathFragment + "/" + resolvedPath;
			lastFragmentWasAbsolute = currPathFragment.charAt(0) === "/";
		}
		resolvedPath = normalizeString(resolvedPath, lastFragmentWasAbsolute);
		if (lastFragmentWasAbsolute) return `/${resolvedPath}`;
		if (resolvedPath.length === 0) return ".";
		return resolvedPath;
	}
	function normalizeFilePath(path) {
		if (path.length === 0) return ".";
		if (path.length === 1) return path;
		const isAbsolute = path.charAt(0) === "/";
		const hasTrailingSlash = path.charAt(path.length - 1) === "/";
		let resultPath = normalizeString(path, isAbsolute);
		if (resultPath.length === 0) if (isAbsolute) return "/";
		else if (hasTrailingSlash) return "./";
		else return ".";
		if (isAbsolute) resultPath = `/${resultPath}`;
		if (hasTrailingSlash) resultPath = `${resultPath}/`;
		return resultPath;
	}
	function normalizeString(path, isAbsolute) {
		const parts = path.split("/").filter((part) => part.length > 0);
		const outputStack = new Array();
		for (let i = 0; i < parts.length; i++) {
			const currPart = parts.at(i);
			if (!currPart) continue;
			if (currPart === ".") continue;
			if (currPart === "..") switch (true) {
				case !isAbsolute && outputStack.length === 0:
				case outputStack.at(-1) === "..": break;
				default:
					outputStack.pop();
					continue;
			}
			outputStack.push(currPart);
		}
		return outputStack.join("/");
	}
	//#endregion
	//#region src/Generator/RstGeneratorState.ts
	var RstGeneratorState = class {
		opts;
		_generatorInput;
		_compiler;
		_basePath;
		_currentDocPath;
		_currentParserOutput;
		_docsCache;
		_simpleNameCache;
		_globalHeaderBuffer = /* @__PURE__ */ new Map();
		_downloads = /* @__PURE__ */ new Map();
		_outputBuffers = [{
			textOutput: "",
			prefixes: []
		}];
		_enableUnicodeConversion = false;
		_enableForcedHtmlMode = false;
		_disableLineBreaksBetweenBlocks = false;
		_disableCommentMarkup = false;
		constructor(opts, generatorInput, compiler) {
			this.opts = opts;
			this._generatorInput = generatorInput;
			this._compiler = compiler;
			if (!this._generatorInput.basePath.startsWith("/") || !this._generatorInput.basePath.endsWith("/")) throw new Error(`basePath:"${this._generatorInput.basePath}" must start and end with "/"`);
			const currentDoc = this._generatorInput.docs.find(({ docPath }) => docPath === this._generatorInput.currentDocPath);
			if (!currentDoc) throw new Error(`Failed to find "${this._generatorInput.currentDocPath}" in generatorInput.docs`);
			this._basePath = getFilePathWithoutRst(normalizeFilePath(this._generatorInput.basePath));
			this._currentDocPath = getFilePathWithoutRst(joinFilePath(this._basePath, currentDoc.docPath));
			this._currentParserOutput = currentDoc.parserOutput;
			this._docsCache = new Map(this._generatorInput.docs.map(({ docPath, parserOutput }) => {
				return [getFilePathWithoutRst(joinFilePath(this._basePath, docPath)), parserOutput];
			}));
			this._simpleNameCache = new Map(this._generatorInput.docs.flatMap(({ docPath, parserOutput }) => {
				const names = [...parserOutput.simpleNameResolver.nodesLinkableFromOutside.keys()];
				const absPath = getFilePathWithoutRst(joinFilePath(this._basePath, docPath));
				return names.map((name) => [name, absPath]);
			}));
			this.visitNode(this._currentParserOutput.root);
		}
		get root() {
			return this._currentParserOutput.root;
		}
		get generatorOutput() {
			if (this._outputBuffers.length !== 1) throw new RstGeneratorError(this, "Corrupt outputBuffer");
			return {
				body: this._outputBuffers[0].textOutput,
				header: [...this._globalHeaderBuffer.values()].join("\n"),
				downloads: [...this._downloads.entries()].map(([srcPath, destPath]) => ({
					srcPath,
					destPath
				}))
			};
		}
		get debugInfo() {
			let str = "";
			str += `\n  basePath        : "${this._basePath}"`;
			str += `\n    resolved from : "${this._generatorInput.basePath}"`;
			str += `\n  currentDocPath  : "${this._currentDocPath}"`;
			str += `\n    resolved from : "${this._generatorInput.currentDocPath}"`;
			return str;
		}
		get simpleNameResolver() {
			return this._currentParserOutput.simpleNameResolver;
		}
		get substitutionResolver() {
			return this._currentParserOutput.substitutionResolver;
		}
		get htmlAttrResolver() {
			return this._currentParserOutput.htmlAttrResolver;
		}
		resolveExternalDoc(srcNode, targetPath) {
			const docPath = getFilePathWithoutRst(targetPath.startsWith("/") ? joinFilePath(this._basePath, targetPath) : resolveFilePath(getPathDirname(this._currentDocPath), targetPath));
			const externalUrl = `${docPath}.html`;
			const parserOutput = this._docsCache.get(docPath);
			if (!parserOutput) throw new RstGeneratorError(this, srcNode, `targetPath:"${docPath}" (resolved from "${targetPath}") not found`);
			return {
				externalUrl,
				externalLabel: parserOutput.root.findFirstChild("Section")?.textContent
			};
		}
		canResolveExternalRef(targetRef) {
			return this._simpleNameCache.has(targetRef);
		}
		resolveExternalRef(srcNode, targetRef) {
			const docPath = this._simpleNameCache.get(targetRef);
			if (!docPath) throw new RstGeneratorError(this, srcNode, `Failed to resolveExternalRef "${targetRef}"`);
			const parserOutput = this._docsCache.get(docPath);
			if (!parserOutput) throw new RstGeneratorError(this, srcNode, `Failed to resolveExternalRef "${targetRef}"`);
			const targetNode = parserOutput.simpleNameResolver.nodesLinkableFromOutside.get(targetRef);
			if (!targetNode) throw new RstGeneratorError(this, srcNode, `Failed to resolveExternalRef "${targetRef}"`);
			const nodeIdAttr = parserOutput.htmlAttrResolver.getNodeHtmlId(targetNode);
			if (!nodeIdAttr) throw new RstGeneratorError(this, srcNode, `Failed to resolveExternalRef "${targetRef}"`);
			return {
				externalUrl: docPath === this._currentDocPath ? `#${nodeIdAttr}` : `${docPath}#${nodeIdAttr}`,
				externalLabel: targetNode instanceof RstSection ? targetNode.textContent : void 0
			};
		}
		resolveHyperlinkRefToUrl(node) {
			if (node.isAnonymous && !node.isEmbeded) {
				const anonymousHyperlinkTarget = this.simpleNameResolver.anonymousHyperlinkRefToTarget.get(node);
				if (!anonymousHyperlinkTarget) throw new RstGeneratorError(this, `Failed to resolve [${node.toShortString()}] (${node.lineNums})`);
				return this.resolveNodeToUrl(anonymousHyperlinkTarget);
			}
			const candidateSimpleNames = new Array();
			if (node.isEmbeded) candidateSimpleNames.push(normalizeSimpleName(`${node.label}<${node.target}>`));
			if (node.isEmbeded && node.isAlias) candidateSimpleNames.push(normalizeSimpleName(node.target.substring(0, node.target.length - 1)));
			candidateSimpleNames.push(normalizeSimpleName(node.target));
			for (const simpleName of candidateSimpleNames) {
				const targetUrl = this.resolveSimpleNameToUrl(simpleName);
				if (targetUrl) return targetUrl;
			}
			return node.target;
		}
		resolveNodeToUrl(node) {
			const simpleName = this.simpleNameResolver.getSimpleName(node);
			const url = this.resolveSimpleNameToUrl(simpleName);
			if (!url) throw new RstGeneratorError(this, node, "Failed to resolveNodeToUrl");
			return url;
		}
		resolveSimpleNameToUrl(simpleName) {
			const seenNodes = /* @__PURE__ */ new Set();
			let currNode = this.simpleNameResolver.resolveSimpleName(simpleName);
			while (currNode && !seenNodes.has(currNode)) {
				seenNodes.add(currNode);
				if (currNode instanceof RstHyperlinkTarget) {
					if (currNode.isAlias) {
						currNode = this.simpleNameResolver.resolveSimpleName(normalizeSimpleName(currNode.target.substring(0, currNode.target.length - 1)));
						continue;
					}
					if (currNode.isTargetingNextNode) {
						currNode = this.simpleNameResolver.resolveIndirectHyperlinkTarget(currNode);
						continue;
					}
					return currNode.target;
				}
				if (currNode instanceof RstHyperlinkRef) {
					if (currNode.isAlias) {
						if (currNode.isEmbeded) currNode = this.simpleNameResolver.resolveSimpleName(normalizeSimpleName(currNode.target.substring(0, currNode.target.length - 1)));
						else currNode = this.simpleNameResolver.resolveSimpleName(normalizeSimpleName(currNode.target));
						continue;
					}
					return currNode.target;
				}
				const idAttr = this.htmlAttrResolver.getNodeHtmlId(currNode);
				if (!idAttr) throw new RstGeneratorError(this, currNode, `Resolved SimpleName:"${simpleName}" to [${currNode.toShortString()}] but it is not marked as linkable in HtmlAttrResolver`);
				return `#${idAttr}`;
			}
			return null;
		}
		resolveCitationDef(citationRef) {
			const citationDef = this.simpleNameResolver.citationRefToDef.get(citationRef);
			if (!citationDef) throw new RstGeneratorError(this, citationRef, "Failed to resolveCitationDef");
			return citationDef;
		}
		resolveCitationDefBacklinks(citationDef) {
			return (this.simpleNameResolver.citationDefBacklinks.get(citationDef) ?? []).map((citationRef) => this.resolveNodeToUrl(citationRef));
		}
		resolveFootnoteDef(footnoteRef) {
			const footnoteDef = this.simpleNameResolver.footnoteRefToDef.get(footnoteRef);
			if (!footnoteDef) throw new RstGeneratorError(this, footnoteRef, "Failed to resolveFootnoteDef");
			return footnoteDef;
		}
		resolveFootnoteDefBacklinks(footnoteDef) {
			return (this.simpleNameResolver.footnoteDefBacklinks.get(footnoteDef) ?? []).map((footnoteRef) => this.resolveNodeToUrl(footnoteRef));
		}
		resolveFootnoteDefLabel(footnoteDef) {
			if (footnoteDef.isAutoSymbol) {
				const symNum = this.simpleNameResolver.footnoteDefToSymNum.get(footnoteDef);
				if (!symNum) throw new RstGeneratorError(this, footnoteDef, "Failed to resolveFootnoteDefLabel");
				return getAutoFootnoteSymbol(symNum);
			}
			const labelNum = this.simpleNameResolver.footnoteDefToLabelNum.get(footnoteDef);
			if (!labelNum) throw new RstGeneratorError(this, footnoteDef, "Failed to resolveFootnoteDefLabel");
			return labelNum.toString();
		}
		resolveFootnoteRefLabel(footnoteRef) {
			const footnoteDef = this.simpleNameResolver.footnoteRefToDef.get(footnoteRef);
			if (!footnoteDef) throw new RstGeneratorError(this, footnoteRef, "Failed to resolveFootnoteRefLabel");
			return this.resolveFootnoteDefLabel(footnoteDef);
		}
		visitNode(node) {
			if (!node) return;
			const handleNode = () => {
				switch (true) {
					case node instanceof RstInterpretedText: {
						const generator = this._compiler.interpretedTextGenerators.get(node.role.toLowerCase());
						if (!generator) throw new RstGeneratorError(this, node, "Missing generator");
						generator.generate(this, node);
						break;
					}
					case node instanceof RstDirective: {
						const generator = this._compiler.directiveGenerators.get(node.directive.toLowerCase());
						if (!generator) throw new RstGeneratorError(this, node, "Missing generator");
						generator.generate(this, node);
						break;
					}
					default: {
						const generator = this._compiler.nodeGenerators.get(node.nodeType);
						if (!generator) throw new RstGeneratorError(this, node, "Missing generator");
						generator.generate(this, node);
					}
				}
			};
			if (this.htmlAttrResolver.hasForcedHtmlClass(node)) this.useForcedHtmlMode(() => {
				handleNode();
			});
			else handleNode();
		}
		visitNodes(nodes) {
			if (nodes.length === 0) return;
			const allNodesAreBlock = nodes.every((node) => !node.isInlineNode);
			for (const [idx, child] of nodes.entries()) {
				this.visitNode(child);
				const notLastChild = idx < nodes.length - 1;
				if (!this.isUsingNoLineBreaksBetweenBlocks && allNodesAreBlock && notLastChild) this.writeLine();
			}
		}
		get _currentBuffer() {
			return this._outputBuffers[this._outputBuffers.length - 1];
		}
		hasLinePrefix() {
			return this._currentBuffer.prefixes.length > 0;
		}
		getAndUpdateLinePrefix() {
			const linePrefix = this._currentBuffer.prefixes.map((prefix) => prefix.val).join("");
			this._currentBuffer.prefixes = (() => {
				const newPrefixes = new Array();
				for (const prefix of this._currentBuffer.prefixes) if (prefix.replacementAfterOnce) newPrefixes.push({ val: prefix.replacementAfterOnce });
				else newPrefixes.push({ val: prefix.val });
				return newPrefixes;
			})();
			return linePrefix;
		}
		usePrefix(prefix, visitChildren) {
			this._currentBuffer.prefixes.push(prefix);
			visitChildren();
			const expectedPrefix = prefix.replacementAfterOnce ?? prefix.val;
			const popped = this._currentBuffer.prefixes.pop();
			if (popped?.val !== expectedPrefix) throw new RstGeneratorError(this, `Invalid prefix popped off stack expected:"${expectedPrefix}" actual:"${popped?.val}"`);
		}
		useIndent(visitChildren) {
			this.usePrefix({ val: " ".repeat(this.opts.outputIndentSize) }, visitChildren);
		}
		useNodeGenerator(nodeGenerator, visitChildren) {
			const nodeType = nodeGenerator.nodeType;
			const prevNodeGenerator = this._compiler.nodeGenerators.get(nodeType);
			this._compiler.nodeGenerators.set(nodeType, nodeGenerator);
			visitChildren();
			if (prevNodeGenerator) this._compiler.nodeGenerators.set(nodeType, prevNodeGenerator);
			else this._compiler.nodeGenerators.delete(nodeType);
		}
		useUnicodeConversion(visitChildren) {
			const alreadyEnabled = this._enableUnicodeConversion;
			if (!alreadyEnabled) this._enableUnicodeConversion = true;
			visitChildren();
			if (!alreadyEnabled) this._enableUnicodeConversion = false;
		}
		get isUsingUnicodeConversion() {
			return this._enableUnicodeConversion;
		}
		useForcedHtmlMode(visitChildren) {
			const alreadyEnabled = this._enableForcedHtmlMode;
			if (!alreadyEnabled) this._enableForcedHtmlMode = true;
			this.useNoLineBreaksBetweenBlocks(visitChildren);
			if (!alreadyEnabled) this._enableForcedHtmlMode = false;
		}
		get isUsingForcedHtmlMode() {
			return this._enableForcedHtmlMode;
		}
		useNoLineBreaksBetweenBlocks(visitChildren) {
			const alreadyDisabled = this._disableLineBreaksBetweenBlocks;
			if (!alreadyDisabled) this._disableLineBreaksBetweenBlocks = true;
			visitChildren();
			if (!alreadyDisabled) this._disableLineBreaksBetweenBlocks = false;
		}
		get isUsingNoLineBreaksBetweenBlocks() {
			return this._disableLineBreaksBetweenBlocks;
		}
		useNoCommentMarkup(visitChildren) {
			const alreadyDisabled = this._disableCommentMarkup;
			if (!alreadyDisabled) this._disableCommentMarkup = true;
			visitChildren();
			if (!alreadyDisabled) this._disableCommentMarkup = false;
		}
		get isUsingNoCommentMarkup() {
			return this._disableCommentMarkup;
		}
		registerGlobalHeader(key, text) {
			this._globalHeaderBuffer.set(key, text);
		}
		registerDownload(targetPath) {
			const downloadSrc = targetPath.startsWith("/") ? joinFilePath(this._basePath, targetPath) : resolveFilePath(getPathDirname(this._currentDocPath), targetPath);
			const fileHash = sha1(downloadSrc);
			const fileName = downloadSrc.split("/").at(-1) ?? downloadSrc;
			const downloadDest = joinFilePath(this._basePath, "_downloads", fileHash, fileName);
			this._downloads.set(downloadSrc, downloadDest);
			return {
				downloadSrc,
				downloadDest,
				fileName
			};
		}
		getChildrenText(visitChildren) {
			this._outputBuffers.push({
				textOutput: "",
				prefixes: []
			});
			visitChildren();
			const lastBuffer = this._outputBuffers.pop();
			if (!lastBuffer) throw new RstGeneratorError(this, "Invalid lastBuffer");
			let bodyText = lastBuffer.textOutput;
			bodyText = bodyText.replace(/^\n+/, "");
			bodyText = bodyText.replace(/\n+$/, "");
			return bodyText;
		}
		writeText(text) {
			const len = this._outputBuffers.length;
			if (len < 1) throw new RstGeneratorError(this, "Invalid lastBuffer");
			if (this._enableUnicodeConversion) text = convertUnicode(text);
			this._outputBuffers[len - 1].textOutput += text;
		}
		writeTextWithLinePrefix(text) {
			this.writeText(text.replaceAll("\n", () => "\n" + this.getAndUpdateLinePrefix()));
		}
		writeLine(text) {
			let line = "";
			if (text) {
				line += this.getAndUpdateLinePrefix();
				line += text.replaceAll(/\n(?!\n)/g, () => "\n" + this.getAndUpdateLinePrefix());
			} else line += this.getAndUpdateLinePrefix().trimEnd();
			this.writeText(line + "\n");
		}
		writeLineVisitor(visitChildren) {
			this.writeText(this.getAndUpdateLinePrefix());
			visitChildren();
			this.writeText("\n");
		}
		writeLineMdContainer(label, root, visitChildren) {
			const getMaxMdContainerDepth = (node) => {
				const selfIsMdContainer = node instanceof RstDirective && this.opts.directivesWillOutputMdContainers.includes(node.directive);
				let maxChildMdContainerDepth = 0;
				for (const child of node.children) maxChildMdContainerDepth = Math.max(maxChildMdContainerDepth, getMaxMdContainerDepth(child));
				return maxChildMdContainerDepth + (selfIsMdContainer ? 1 : 0);
			};
			const numNestedContainers = getMaxMdContainerDepth(root);
			const dots = ":::".repeat(numNestedContainers);
			this.writeLine(`${dots} ${label}`);
			visitChildren();
			this.writeLine(dots);
		}
		writeLineHtmlTag(tag, node, visitChildren) {
			this.writeLineHtmlTagWithAttr(tag, node, new HtmlAttributeStore(), visitChildren);
		}
		writeLineHtmlTagWithAttr(tag, node, attrs, visitChildren) {
			const isSelfClosing = visitChildren === void 0;
			this.writeLineVisitor(() => {
				this.writeTextHtmlTagStart(tag, node, attrs, isSelfClosing);
			});
			if (visitChildren) this.useIndent(() => {
				visitChildren();
			});
			if (!isSelfClosing) this.writeLineVisitor(() => {
				this.writeTextHtmlTagEnd(tag);
			});
		}
		writeLineHtmlTagInSameLine(tag, node, visitChildren) {
			this.writeLineHtmlTagWithAttrInSameLine(tag, node, new HtmlAttributeStore(), visitChildren);
		}
		writeLineHtmlTagWithAttrInSameLine(tag, node, attrs, visitChildren) {
			const isSelfClosing = visitChildren === void 0;
			this.writeLineVisitor(() => {
				this.writeTextHtmlTagStart(tag, node, attrs, isSelfClosing);
				visitChildren?.();
				if (!isSelfClosing) this.writeTextHtmlTagEnd(tag);
			});
		}
		writeTextHtmlTagStart(tag, node, attrs, isSelfClosing) {
			this.writeText("<");
			this.writeText(tag);
			if (node) {
				const htmlId = this.htmlAttrResolver.getNodeHtmlId(node);
				if (htmlId) attrs.set("id", htmlId);
				const htmlClassDirectives = this.htmlAttrResolver.getNodeHtmlClasses(node);
				if (htmlClassDirectives.length > 0) attrs.appendAll("class", htmlClassDirectives);
			}
			this.writeText(attrs.toString());
			if (isSelfClosing) this.writeText(" />");
			else this.writeText(">");
		}
		writeTextHtmlTagEnd(tag) {
			this.writeText(`</${tag}>`);
		}
		writeLineHtmlComment(text) {
			if (!text) return;
			const lines = text.split("\n");
			if (lines.length === 1) if (this.isUsingNoCommentMarkup) this.writeLine(lines[0]);
			else this.writeLine(`<!-- ${lines[0]} -->`);
			else {
				if (!this.isUsingNoCommentMarkup) this.writeLine("<!--");
				this.useIndent(() => {
					for (const line of lines) this.writeLine(line);
				});
				if (!this.isUsingNoCommentMarkup) this.writeLine("-->");
			}
		}
		writeLineMdComment(text) {
			if (!text) return;
			if (this.isUsingForcedHtmlMode) {
				this.writeLineHtmlComment(text);
				return;
			}
			const lines = text.split("\n");
			for (const line of lines) {
				if (!line) continue;
				if (this.isUsingNoCommentMarkup) this.writeLine(line);
				else this.writeLine(`[${line}]: #`);
			}
		}
	};
	//#endregion
	//#region src/Generator/RstGeneratorError.ts
	var RstGeneratorError = class RstGeneratorError extends Error {
		constructor(generatorState, ...args) {
			let message = "";
			let srcNode;
			if (args.length === 2) {
				const [node, msg] = args;
				message += msg;
				srcNode = node;
			} else {
				const [msg] = args;
				message += msg;
				srcNode = null;
			}
			message += "\n";
			message += generatorState.debugInfo;
			message += "\n";
			if (srcNode) {
				message += "\n";
				message += srcNode.toString();
			}
			super(message);
			this.name = "RstGeneratorError";
			if (Error.captureStackTrace) Error.captureStackTrace(this, RstGeneratorError);
		}
	};
	//#endregion
	//#region src/RstNode/Block/Paragraph.ts
	var RstParagraph = class RstParagraph extends RstNode {
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstParagraph(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstParagraph(registrar, structuredClone(this.source), children);
		}
		get nodeType() {
			return "Paragraph";
		}
		get willRenderVisibleContent() {
			return !(this.textContent === "::" && this.getNextSibling()?.nodeType === "LiteralBlock");
		}
		getOutputText(generatorState) {
			const childText = generatorState.getChildrenText(() => {
				generatorState.visitNodes(this.children);
			});
			switch (true) {
				case this.getNextSibling()?.nodeType !== "LiteralBlock": return childText;
				case childText === "::": return null;
				case childText.endsWith(" ::"): return childText.substring(0, childText.length - 3);
				case childText.endsWith("::"): return childText.substring(0, childText.length - 1);
			}
			throw new RstGeneratorError(generatorState, "Invalid childText");
		}
	};
	//#endregion
	//#region src/RstNode/Block/Transition.ts
	var RstTransition = class RstTransition extends RstNode {
		constructor(registrar, source) {
			super(registrar, source);
		}
		static reviveRstNodeFromJson(registrar, json) {
			return new RstTransition(registrar, structuredClone(json.source));
		}
		clone(registrar) {
			return new RstTransition(registrar, structuredClone(this.source));
		}
		get nodeType() {
			return "Transition";
		}
	};
	//#endregion
	//#region src/RstNode/ExplicitMarkup/CitationDefGroup.ts
	var RstCitationDefGroup = class RstCitationDefGroup extends RstNode {
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstCitationDefGroup(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstCitationDefGroup(registrar, structuredClone(this.source), children);
		}
		get nodeType() {
			return "CitationDefGroup";
		}
	};
	//#endregion
	//#region src/RstNode/ExplicitMarkup/Comment.ts
	var RstComment = class RstComment extends RstNode {
		_rawText;
		constructor(registrar, source, rawText) {
			super(registrar, source);
			this._rawText = rawText;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { rawText: this._rawText };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			return new RstComment(registrar, structuredClone(json.source), json.data.rawText);
		}
		clone(registrar) {
			return new RstComment(registrar, structuredClone(this.source), this._rawText);
		}
		get nodeType() {
			return "Comment";
		}
		get willRenderVisibleContent() {
			return false;
		}
		get shouldExportPlainText() {
			return true;
		}
		get textContent() {
			return removeEscapeChar(this._rawText);
		}
		get rawTextContent() {
			return this._rawText;
		}
	};
	//#endregion
	//#region src/RstNode/ExplicitMarkup/FootnoteDefGroup.ts
	var RstFootnoteDefGroup = class RstFootnoteDefGroup extends RstNode {
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstFootnoteDefGroup(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstFootnoteDefGroup(registrar, structuredClone(this.source), children);
		}
		get nodeType() {
			return "FootnoteDefGroup";
		}
	};
	//#endregion
	//#region src/RstNode/ExplicitMarkup/SubstitutionDef.ts
	var RstSubstitutionDef = class RstSubstitutionDef extends RstNode {
		_rawNeedle;
		_rawDirective;
		_initContent;
		_config;
		constructor(registrar, source, children = [], rawNeedle, rawDirective, initContent, config) {
			super(registrar, source, children);
			this._rawNeedle = rawNeedle;
			this._rawDirective = rawDirective;
			this._initContent = initContent;
			this._config = config;
		}
		toObject() {
			const root = super.toObject();
			root.data = {
				needle: this.needle,
				directive: this.directive
			};
			if (this.initContent.length > 0) root.data.initContent = this.initContent.map((node) => node.toObject());
			if (this.config) root.data.config = this.config.toObject();
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = {
				rawNeedle: this._rawNeedle,
				rawDirective: this._rawDirective,
				initContent: this.initContent.map((node) => node.toJSON()),
				config: this.config?.toJSON() ?? null
			};
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const initContent = json.data.initContent.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			const config = json.data.config ? RstFieldList.reviveRstNodeFromJson(registrar, json.data.config) : null;
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstSubstitutionDef(registrar, structuredClone(json.source), children, json.data.rawNeedle, json.data.rawDirective, initContent, config);
		}
		clone(registrar) {
			const initContent = this.initContent.map((child) => child.clone(registrar));
			const config = this.config?.clone(registrar) ?? null;
			const children = this.children.map((child) => child.clone(registrar));
			return new RstSubstitutionDef(registrar, structuredClone(this.source), children, this._rawNeedle, this._rawDirective, initContent, config);
		}
		get nodeType() {
			return "SubstitutionDef";
		}
		get willRenderVisibleContent() {
			return false;
		}
		get needle() {
			return removeEscapeChar(this._rawNeedle);
		}
		get directive() {
			return removeEscapeChar(this._rawDirective);
		}
		get initContent() {
			return this._initContent;
		}
		get initContentText() {
			return this._initContent.map((child) => child.textContent).join();
		}
		get config() {
			return this._config;
		}
		toShortString() {
			let str = `${super.toShortString()} needle:"${this.needle}" directive:"${this.directive}"`;
			if (this.initContentText) str += ` initContentText:"${this.initContentText}"`;
			return str;
		}
	};
	//#endregion
	//#region src/RstNode/List/BulletList.ts
	var RstBulletList = class RstBulletList extends RstNode {
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstBulletList(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstBulletList(registrar, structuredClone(this.source), children);
		}
		get nodeType() {
			return "BulletList";
		}
	};
	//#endregion
	//#region src/utils/romanToInt.ts
	var romanUpperRe = /(I+|[MDCLXVI]{2,})/;
	var romanLowerRe = /(i+|[mdclxvi]{2,})/;
	function romanToInt(s) {
		s = s.toUpperCase();
		let sum = 0;
		for (let i = 0; i < s.length; i++) {
			const curr = s[i];
			const next = s[i + 1];
			if (curr === "V") sum += 5;
			else if (curr === "L") sum += 50;
			else if (curr === "D") sum += 500;
			else if (curr === "M") sum += 1e3;
			else if (curr === "I") if (next === "V" || next === "X") sum -= 1;
			else sum += 1;
			else if (curr === "X") if (next === "L" || next === "C") sum -= 10;
			else sum += 10;
			else if (curr === "C") if (next === "D" || next === "M") sum -= 100;
			else sum += 100;
		}
		return sum;
	}
	//#endregion
	//#region src/RstNode/List/BulletListItem.ts
	var RstBulletListItem = class RstBulletListItem extends RstNode {
		bullet;
		constructor(registrar, source, children = [], bullet) {
			super(registrar, source, children);
			this.bullet = bullet;
		}
		toObject() {
			const root = super.toObject();
			root.data = { bullet: this.bullet };
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { bullet: this.bullet };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstBulletListItem(registrar, structuredClone(json.source), children, json.data.bullet);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstBulletListItem(registrar, structuredClone(this.source), children, this.bullet);
		}
		get nodeType() {
			return "BulletListItem";
		}
		toShortString() {
			return `${super.toShortString()} "${this.bullet}"`;
		}
		isEnumeratedListFirstValue() {
			switch (this.bullet) {
				case "#":
				case "1":
				case "A":
				case "a":
				case "I":
				case "i": return true;
			}
			return false;
		}
		getEnumeratedListValue(generatorState) {
			if (this.bullet === "#") {
				const idx = this.getMyIndexInParent();
				if (idx === null) throw new RstGeneratorError(generatorState, this, "Failed to getEnumeratedListValue (failed to getMyIndexInParent)");
				return idx + 1;
			} else {
				const parent = this.getParent("EnumeratedList");
				if (!parent) throw new RstGeneratorError(generatorState, this, "Failed to getEnumeratedListValue (failed to getParent)");
				switch (parent.listType) {
					case "AlphabetUpper":
					case "AlphabetLower": return this.bullet.toLowerCase().charCodeAt(0) - "a".charCodeAt(0) + 1;
					case "RomanUpper":
					case "RomanLower": return romanToInt(this.bullet);
					default: return parseInt(this.bullet);
				}
			}
		}
	};
	//#endregion
	//#region src/RstNode/List/DefinitionList.ts
	var RstDefinitionList = class RstDefinitionList extends RstNode {
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstDefinitionList(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstDefinitionList(registrar, structuredClone(this.source), children);
		}
		get nodeType() {
			return "DefinitionList";
		}
	};
	//#endregion
	//#region src/RstNode/List/DefinitionListItem.ts
	var RstDefinitionListItem = class RstDefinitionListItem extends RstNode {
		term;
		classifiers;
		definition;
		constructor(registrar, source, term, classifiers, definition) {
			super(registrar, source, definition);
			this.term = term;
			this.classifiers = classifiers;
			this.definition = definition;
		}
		toObject() {
			const root = super.toObject();
			root.data = {
				term: this.term.map((node) => node.toObject()),
				classifiers: this.classifiers.map((classifier) => classifier.map((node) => node.toObject())),
				definition: this.definition.map((bodyNode) => bodyNode.toObject())
			};
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = {
				term: this.term.map((node) => node.toJSON()),
				classifiers: this.classifiers.map((classifier) => classifier.map((node) => node.toJSON())),
				definition: this.definition.map((bodyNode) => bodyNode.toJSON())
			};
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const term = json.data.term.map((childJson) => registrar.reviveRstTextFromJson(childJson));
			const classifiers = json.data.classifiers.map((classifierTextNodes) => classifierTextNodes.map((childJson) => registrar.reviveRstTextFromJson(childJson)));
			const definition = json.data.definition.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstDefinitionListItem(registrar, structuredClone(json.source), term, classifiers, definition);
		}
		clone(registrar) {
			const term = this.term.map((child) => child.clone(registrar));
			const classifiers = this.classifiers.map((classifierTextNodes) => classifierTextNodes.map((child) => child.clone(registrar)));
			const definition = this.definition.map((child) => child.clone(registrar));
			return new RstDefinitionListItem(registrar, structuredClone(this.source), term, classifiers, definition);
		}
		get nodeType() {
			return "DefinitionListItem";
		}
		get shouldExportPlainText() {
			return false;
		}
		get shouldExportChildren() {
			return false;
		}
		toString(depth = 0) {
			const selfTab = "  ".repeat(depth);
			let str = selfTab + `[${this.toShortString()}] (${this.lineNums})\n`;
			str += selfTab + "  (Term)\n";
			for (const node of this.term) str += node.toString(depth + 2);
			str += selfTab + `  (Classifiers len:${this.classifiers.length})
`;
			for (const classifier of this.classifiers) {
				str += selfTab + "    (Classifier)\n";
				for (const node of classifier) str += node.toString(depth + 3);
			}
			str += selfTab + "  (Definition)\n";
			for (const node of this.definition) str += node.toString(depth + 2);
			return str;
		}
	};
	//#endregion
	//#region src/RstNode/List/EnumeratedList.ts
	var RstEnumeratedList = class RstEnumeratedList extends RstNode {
		listType;
		constructor(registrar, source, children = [], listType) {
			super(registrar, source, children);
			this.listType = listType;
		}
		toObject() {
			const root = super.toObject();
			root.data = { listType: this.listType };
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { listType: this.listType };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstEnumeratedList(registrar, structuredClone(json.source), children, json.data.listType);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstEnumeratedList(registrar, structuredClone(this.source), children, this.listType);
		}
		get nodeType() {
			return "EnumeratedList";
		}
		toShortString() {
			return `${super.toShortString()} "${this.listType}"`;
		}
	};
	//#endregion
	//#region src/RstNode/List/OptionList.ts
	var RstOptionList = class RstOptionList extends RstNode {
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstOptionList(registrar, structuredClone(json.source), children);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstOptionList(registrar, structuredClone(this.source), children);
		}
		get nodeType() {
			return "OptionList";
		}
	};
	//#endregion
	//#region src/RstNode/List/OptionListItem.ts
	var RstOptionListItem = class RstOptionListItem extends RstNode {
		options;
		constructor(registrar, source, children = [], options) {
			super(registrar, source, children);
			this.options = options;
		}
		toObject() {
			const root = super.toObject();
			root.data = { options: this.options };
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { options: this.options };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstOptionListItem(registrar, structuredClone(json.source), children, structuredClone(json.data.options));
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstOptionListItem(registrar, structuredClone(this.source), children, structuredClone(this.options));
		}
		get nodeType() {
			return "OptionListItem";
		}
		toString(depth = 0) {
			const selfTab = "  ".repeat(depth);
			let str = selfTab + `[${this.toShortString()}] (${this.lineNums})\n`;
			str += selfTab + `  (Options len:${this.options.length})
`;
			for (const option of this.options) str += selfTab + `    name:"${option.name}" delimiter:"${option.delimiter}" rawArgName:"${option.rawArgName}"
`;
			str += selfTab + "  (Description)\n";
			for (const node of this.children) str += node.toString(depth + 2);
			return str;
		}
	};
	//#endregion
	//#region src/RstNode/Table/TableCell.ts
	var RstTableCell = class RstTableCell extends RstNode {
		rowSpan;
		colSpan;
		characterWidth;
		constructor(registrar, source, children = [], rowSpan, colSpan, characterWidth) {
			if (rowSpan < 1 || colSpan < 1) throw new Error(`Invalid colspan:${colSpan} rowspan:${rowSpan}`);
			super(registrar, source, children);
			this.rowSpan = rowSpan;
			this.colSpan = colSpan;
			this.characterWidth = characterWidth;
		}
		toObject() {
			const root = super.toObject();
			if (this.rowSpan !== 1 || this.colSpan !== 1) root.data = {
				rowSpan: this.rowSpan,
				colSpan: this.colSpan
			};
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = {
				rowSpan: this.rowSpan,
				colSpan: this.colSpan,
				characterWidth: this.characterWidth
			};
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstTableCell(registrar, structuredClone(json.source), children, json.data.rowSpan, json.data.colSpan, json.data.characterWidth);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstTableCell(registrar, structuredClone(this.source), children, this.rowSpan, this.colSpan, this.characterWidth);
		}
		get nodeType() {
			return "TableCell";
		}
		toShortString() {
			return `${super.toShortString()} rowSpan:${this.rowSpan} colSpan:${this.colSpan}`;
		}
	};
	//#endregion
	//#region src/RstNode/Table/Table.ts
	var RstTable = class RstTable extends RstNode {
		headRows;
		bodyRows;
		isComplexTable;
		constructor(registrar, source, headRows, bodyRows) {
			super(registrar, source, [...headRows, ...bodyRows]);
			this.headRows = headRows;
			this.bodyRows = bodyRows;
			const hasHeaderRow = headRows.length === 1;
			const hasSpanningCells = this.hasChild((child) => child instanceof RstTableCell && (child.colSpan > 1 || child.rowSpan > 1));
			const hasNonParagraphCellContent = this.hasChild((child) => child instanceof RstTableCell && child.hasChild((cellChild) => !cellChild.isInlineNode && !(cellChild instanceof RstParagraph)));
			this.isComplexTable = !hasHeaderRow || hasSpanningCells || hasNonParagraphCellContent;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = {
				headRows: this.headRows.map((child) => child.toJSON()),
				bodyRows: this.bodyRows.map((child) => child.toJSON())
			};
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const headRows = json.data.headRows.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			const bodyRows = json.data.bodyRows.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstTable(registrar, structuredClone(json.source), headRows, bodyRows);
		}
		clone(registrar) {
			const headRows = this.headRows.map((row) => row.clone(registrar));
			const bodyRows = this.bodyRows.map((row) => row.clone(registrar));
			return new RstTable(registrar, structuredClone(this.source), headRows, bodyRows);
		}
		get nodeType() {
			return "Table";
		}
	};
	//#endregion
	//#region src/RstNode/Table/TableRow.ts
	var RstTableRow = class RstTableRow extends RstNode {
		isHeadRow;
		constructor(registrar, source, children = [], isHeadRow) {
			super(registrar, source, children);
			this.isHeadRow = isHeadRow;
		}
		toObject() {
			const root = super.toObject();
			if (this.isHeadRow) root.data = { isHeadRow: this.isHeadRow };
			return root;
		}
		toJSON() {
			const root = super.toJSON();
			root.data = { isHeadRow: this.isHeadRow };
			return root;
		}
		static reviveRstNodeFromJson(registrar, json) {
			const children = json.children.map((childJson) => registrar.reviveRstNodeFromJson(childJson));
			return new RstTableRow(registrar, structuredClone(json.source), children, json.data.isHeadRow);
		}
		clone(registrar) {
			const children = this.children.map((child) => child.clone(registrar));
			return new RstTableRow(registrar, structuredClone(this.source), children, this.isHeadRow);
		}
		get nodeType() {
			return "TableRow";
		}
		toShortString() {
			return `${super.toShortString()} isHeadRow:${this.isHeadRow}`;
		}
	};
	//#endregion
	//#region src/Parser/RstNodeRegistrar.ts
	var RstNodeRegistrar = class {
		_nodes = new Array();
		_nodesOfType = /* @__PURE__ */ new Map();
		registerNewNode(node) {
			if (!this._nodesOfType.has(node.nodeType)) this._nodesOfType.set(node.nodeType, []);
			this._nodes.push(node);
			this._nodesOfType.get(node.nodeType)?.push(node);
			return {
				id: this._nodes.length,
				nthOfType: this._nodesOfType.get(node.nodeType)?.length ?? 3735928559
			};
		}
		reviveRstNodeFromJson(json) {
			switch (json.type) {
				case "Document": return RstDocument.reviveRstNodeFromJson(this, json);
				case "Section": return RstSection.reviveRstNodeFromJson(this, json);
				case "Transition": return RstTransition.reviveRstNodeFromJson(this, json);
				case "Paragraph": return RstParagraph.reviveRstNodeFromJson(this, json);
				case "BulletList": return RstBulletList.reviveRstNodeFromJson(this, json);
				case "BulletListItem": return RstBulletListItem.reviveRstNodeFromJson(this, json);
				case "EnumeratedList": return RstEnumeratedList.reviveRstNodeFromJson(this, json);
				case "DefinitionList": return RstDefinitionList.reviveRstNodeFromJson(this, json);
				case "DefinitionListItem": return RstDefinitionListItem.reviveRstNodeFromJson(this, json);
				case "FieldList": return RstFieldList.reviveRstNodeFromJson(this, json);
				case "FieldListItem": return RstFieldListItem.reviveRstNodeFromJson(this, json);
				case "OptionList": return RstOptionList.reviveRstNodeFromJson(this, json);
				case "OptionListItem": return RstOptionListItem.reviveRstNodeFromJson(this, json);
				case "LiteralBlock": return RstLiteralBlock.reviveRstNodeFromJson(this, json);
				case "LineBlock": return RstLineBlock.reviveRstNodeFromJson(this, json);
				case "LineBlockLine": return RstLineBlockLine.reviveRstNodeFromJson(this, json);
				case "Blockquote": return RstBlockquote.reviveRstNodeFromJson(this, json);
				case "BlockquoteAttribution": return RstBlockquoteAttribution.reviveRstNodeFromJson(this, json);
				case "DoctestBlock": return RstDoctestBlock.reviveRstNodeFromJson(this, json);
				case "Table": return RstTable.reviveRstNodeFromJson(this, json);
				case "TableRow": return RstTableRow.reviveRstNodeFromJson(this, json);
				case "TableCell": return RstTableCell.reviveRstNodeFromJson(this, json);
				case "FootnoteDefGroup": return RstFootnoteDefGroup.reviveRstNodeFromJson(this, json);
				case "FootnoteDef": return RstFootnoteDef.reviveRstNodeFromJson(this, json);
				case "CitationDefGroup": return RstCitationDefGroup.reviveRstNodeFromJson(this, json);
				case "CitationDef": return RstCitationDef.reviveRstNodeFromJson(this, json);
				case "HyperlinkTarget": return RstHyperlinkTarget.reviveRstNodeFromJson(this, json);
				case "Directive": return RstDirective.reviveRstNodeFromJson(this, json);
				case "SubstitutionDef": return RstSubstitutionDef.reviveRstNodeFromJson(this, json);
				case "Comment": return RstComment.reviveRstNodeFromJson(this, json);
				default: return this.reviveRstTextFromJson(json);
			}
		}
		reviveRstTextFromJson(json) {
			switch (json.type) {
				case "Text": return RstText.reviveRstNodeFromJson(this, json);
				case "StrongEmphasis": return RstStrongEmphasis.reviveRstNodeFromJson(this, json);
				case "Emphasis": return RstEmphasis.reviveRstNodeFromJson(this, json);
				case "InterpretedText": return RstInterpretedText.reviveRstNodeFromJson(this, json);
				case "InlineLiteral": return RstInlineLiteral.reviveRstNodeFromJson(this, json);
				case "SubstitutionRef": return RstSubstitutionRef.reviveRstNodeFromJson(this, json);
				case "InlineInternalTarget": return RstInlineInternalTarget.reviveRstNodeFromJson(this, json);
				case "FootnoteRef": return RstFootnoteRef.reviveRstNodeFromJson(this, json);
				case "CitationRef": return RstCitationRef.reviveRstNodeFromJson(this, json);
				case "HyperlinkRef": return RstHyperlinkRef.reviveRstNodeFromJson(this, json);
				default: throw new Error(`Unhandled nodeType:"${json.type}"`);
			}
		}
	};
	//#endregion
	//#region src/utils/mergeSequentialTextNodes.ts
	function mergeSequentialTextNodes(registrar, tokens) {
		const mergedTokens = new Array();
		if (tokens.length > 0) mergedTokens.push(tokens[0]);
		for (let i = 1; i < tokens.length; i++) {
			const prevToken = mergedTokens.at(-1);
			const currToken = tokens[i];
			if (prevToken?.nodeType === "Text" && currToken.nodeType === "Text") mergedTokens[mergedTokens.length - 1] = new RstText(registrar, currToken.source, prevToken.textContent + currToken.textContent);
			else mergedTokens.push(currToken);
		}
		return mergedTokens;
	}
	//#endregion
	//#region src/Parser/RstParserError.ts
	var RstParserError = class RstParserError extends Error {
		_parserState;
		_msg;
		constructor(parserState, msg) {
			super(msg);
			this.name = "RstParserError";
			this._parserState = parserState;
			this._msg = msg;
			if (Error.captureStackTrace) Error.captureStackTrace(this, RstParserError);
		}
		toJSON() {
			return {
				name: this.name,
				stack: this.stack,
				msg: this._msg
			};
		}
		toString() {
			let str = `${this.name}: ${this._msg}`;
			str += `\n  line:${this._parserState.lineIdx}`;
			return str;
		}
	};
	//#endregion
	//#region src/RstNode/List/EnumeratedListType.ts
	function getEnumeratedListType(bulletValue) {
		switch (true) {
			case romanUpperRe.test(bulletValue): return "RomanUpper";
			case romanLowerRe.test(bulletValue): return "RomanLower";
			case bulletValue === "#":
			case /^[0-9]+$/.test(bulletValue): return "Arabic";
			case /^[A-Z]$/.test(bulletValue): return "AlphabetUpper";
			case /^[a-z]$/.test(bulletValue): return "AlphabetLower";
			default: return null;
		}
	}
	function isSequentialBullet(currBulletValue, prevBulletValue) {
		if (!prevBulletValue) return true;
		if (currBulletValue === "#") return true;
		const prevType = getEnumeratedListType(prevBulletValue);
		const currType = getEnumeratedListType(currBulletValue);
		if (prevType !== currType) return false;
		switch (currType) {
			case "Arabic": {
				const prev = parseInt(prevBulletValue);
				const curr = parseInt(currBulletValue);
				return prev + 1 === curr;
			}
			case "AlphabetUpper":
			case "AlphabetLower": {
				const prev = prevBulletValue.toUpperCase().charCodeAt(0);
				const curr = currBulletValue.toUpperCase().charCodeAt(0);
				return prev + 1 === curr;
			}
			case "RomanUpper":
			case "RomanLower": {
				const prev = romanToInt(prevBulletValue.toUpperCase());
				const curr = romanToInt(currBulletValue.toUpperCase());
				return prev + 1 === curr;
			}
			default: return true;
		}
	}
	//#endregion
	//#region src/utils/mergeSequentialLists.ts
	function mergeSequentialLists(registrar, nodes) {
		if (nodes.length === 0) return [];
		const mergedNodes = new Array();
		mergedNodes.push(nodes[0]);
		for (let i = 1; i < nodes.length; i++) {
			const prevNode = mergedNodes[mergedNodes.length - 1];
			const currNode = nodes[i];
			const mergedSource = {
				startLineIdx: prevNode.source.startLineIdx,
				endLineIdx: currNode.source.endLineIdx
			};
			const mergedChildren = [...prevNode.children, ...currNode.children];
			switch (true) {
				case isCompatibleBulletLists(prevNode, currNode):
					mergedNodes.pop();
					mergedNodes.push(new RstBulletList(registrar, mergedSource, mergedChildren));
					break;
				case isCompatibleDefinitionLists(prevNode, currNode):
					mergedNodes.pop();
					mergedNodes.push(new RstDefinitionList(registrar, mergedSource, mergedChildren));
					break;
				case isCompatibleFieldLists(prevNode, currNode):
					mergedNodes.pop();
					mergedNodes.push(new RstFieldList(registrar, mergedSource, mergedChildren));
					break;
				case isCompatibleOptionLists(prevNode, currNode):
					mergedNodes.pop();
					mergedNodes.push(new RstOptionList(registrar, mergedSource, mergedChildren));
					break;
				case isCompatibleEnumeratedLists(prevNode, currNode):
					mergedNodes.pop();
					mergedNodes.push(new RstEnumeratedList(registrar, mergedSource, mergedChildren, prevNode.listType));
					break;
				default: mergedNodes.push(currNode);
			}
		}
		return mergedNodes;
	}
	function isCompatibleBulletLists(prevNode, currNode) {
		return prevNode instanceof RstBulletList && currNode instanceof RstBulletList;
	}
	function isCompatibleDefinitionLists(prevNode, currNode) {
		return prevNode instanceof RstDefinitionList && currNode instanceof RstDefinitionList;
	}
	function isCompatibleFieldLists(prevNode, currNode) {
		return prevNode instanceof RstFieldList && currNode instanceof RstFieldList;
	}
	function isCompatibleOptionLists(prevNode, currNode) {
		return prevNode instanceof RstOptionList && currNode instanceof RstOptionList;
	}
	function isCompatibleEnumeratedLists(prevNode, currNode) {
		if (!(prevNode instanceof RstEnumeratedList)) return false;
		if (!(currNode instanceof RstEnumeratedList)) return false;
		if (prevNode.listType !== currNode.listType) return false;
		const prevListLastBullet = prevNode.children.at(-1)?.children.at(-1);
		const currListFirstBullet = currNode.children.at(0)?.children.at(0);
		if (!(prevListLastBullet instanceof RstBulletListItem)) return false;
		if (!(currListFirstBullet instanceof RstBulletListItem)) return false;
		if (!isSequentialBullet(prevListLastBullet.bullet, currListFirstBullet.bullet)) return false;
		return true;
	}
	//#endregion
	//#region src/Parser/NodeParsers/fieldListParser.ts
	var fieldListItemRe = /* @__PURE__ */ new RegExp("^[ ]*:(?![: ])(?<fieldName>(?:[^:\\\\]|\\\\.|:(?!([ `]|$)))*)(?<![ ]):(?: (?<firstLineText>.+))?$");
	var fieldListParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		const listItems = new Array();
		while (true) {
			parserState.consumeAllNewLines();
			const listItem = parseListItem$4(parserState, indentSize);
			if (!listItem) break;
			listItems.push(listItem);
		}
		if (listItems.length === 0) return null;
		const endLineIdx = parserState.lineIdx;
		return new RstFieldList(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, listItems);
	} };
	function parseListItem$4(parserState, indentSize) {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(fieldListItemRe);
		const fieldName = firstLineMatches?.groups?.fieldName;
		if (!fieldName) return null;
		const fieldNameNodes = parserState.parseInlineNodes(fieldName, {
			startLineIdx,
			endLineIdx: startLineIdx + 1
		});
		parserState.consume();
		const firstLineText = firstLineMatches.groups?.firstLineText ?? "";
		const bodyIndentSize = parserState.peekNestedIndentSize(indentSize);
		const initContent = parserState.parseInitContent(bodyIndentSize, firstLineText, startLineIdx);
		const listItemChildren = parserState.parseBodyNodes(bodyIndentSize, "OptionListItem", initContent);
		const endLineIdx = parserState.lineIdx;
		return new RstFieldListItem(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, fieldNameNodes, listItemChildren);
	}
	//#endregion
	//#region src/Parser/RstParserState.ts
	var RstParserState = class RstParserState {
		opts;
		_tokenIdx;
		_tokens;
		_compiler;
		_registrar;
		_sectionMarkers;
		_lineOffset;
		rootBodyNodes;
		rootSource;
		constructor(opts, tokens, compiler, registrar = new RstNodeRegistrar(), lineOffset = 0) {
			this.opts = opts;
			this._tokenIdx = 0;
			this._tokens = tokens;
			this._compiler = compiler;
			this._registrar = registrar;
			this._sectionMarkers = [];
			this._lineOffset = lineOffset;
			const startLineIdx = this.lineIdx;
			this.rootBodyNodes = this.parseBodyNodes(0, "Document");
			this.rootSource = {
				startLineIdx,
				endLineIdx: this.lineIdx
			};
		}
		get parserOutput() {
			const root = this.opts.parseFirstFieldListAsDocumentMeta && this.rootBodyNodes.length >= 1 && this.rootBodyNodes[0] instanceof RstFieldList ? new RstDocument(this._registrar, this.rootSource, this.rootBodyNodes.slice(1), this.rootBodyNodes[0]) : new RstDocument(this._registrar, this.rootSource, this.rootBodyNodes, null);
			return this._compiler.createParserOutput(root);
		}
		get registrar() {
			return this._registrar;
		}
		registerSectionMarker(marker) {
			if (!this._sectionMarkers.includes(marker)) this._sectionMarkers.push(marker);
			return this._sectionMarkers.indexOf(marker) + 1;
		}
		get lineIdx() {
			return this._tokenIdx + this._lineOffset;
		}
		getTokens(startIdx, endIdx) {
			return this._tokens.slice(startIdx, endIdx);
		}
		advance(n) {
			if (n < 1) throw new RstParserError(this, `Invalid n:${n}`);
			const newIdx = this._tokenIdx + n;
			if (newIdx > this._tokens.length) throw new RstParserError(this, `Out of bounds n:${n} newIdx:${newIdx}`);
			this._tokenIdx = newIdx;
		}
		consume() {
			if (!this.canConsume()) throw new RstParserError(this, `Invalid tokenIdx:${this._tokenIdx}`);
			return this._tokens[this._tokenIdx++];
		}
		consumeAllNewLines() {
			while (this.peekIsNewLine()) this.consume();
		}
		canConsume(offset = 0) {
			const idx = this._tokenIdx + offset;
			return idx >= 0 && idx < this._tokens.length;
		}
		peek(offset = 0) {
			const idx = this._tokenIdx + offset;
			if (idx < 0 || idx >= this._tokens.length) return null;
			return this._tokens[idx];
		}
		peekIsNewLine(offset = 0) {
			const nextToken = this.peek(offset);
			if (!nextToken) return false;
			return nextToken.str.trim().length === 0;
		}
		peekIsContent(offset = 0) {
			const nextToken = this.peek(offset);
			if (!nextToken) return false;
			return nextToken.str.trim().length > 0;
		}
		peekTest(re, offset = 0) {
			const nextToken = this.peek(offset);
			if (!nextToken) return null;
			return re.exec(nextToken.str);
		}
		peekIndentSize(offset = 0) {
			return this.peek(offset)?.str.search(/\S|$/) ?? 0;
		}
		peekIsIndented(expectedIndentSize, offset = 0) {
			return this.peekIndentSize(offset) === expectedIndentSize;
		}
		peekIsAtleastIndented(expectedIndentSize, offset = 0) {
			return this.peekIndentSize(offset) >= expectedIndentSize;
		}
		/**
		* Returns the smallest nested indent size (guaranteed to be greater than currentIndentSize)
		*
		* Otherwise this returns default of `currentIndentSize + 1`
		*
		* **NOTE:** This does not imply the existence of nested blocks, just the indentation of what they should be at if they exists
		*/
		peekNestedIndentSize(currentIndentSize, nextIndentSize = 1) {
			const defaultNestedIndentSize = currentIndentSize + nextIndentSize;
			let offset = 0;
			let bodyIndentSize = Number.MAX_SAFE_INTEGER;
			let foundNestedContent = false;
			while (true) {
				if (!this.canConsume(offset)) break;
				const lineIndentSize = this.peekIndentSize(offset);
				if (this.peekIsContent(offset) && lineIndentSize <= currentIndentSize) break;
				if (this.peekIsContent(offset)) {
					bodyIndentSize = Math.min(bodyIndentSize, lineIndentSize);
					foundNestedContent = true;
				}
				offset += 1;
			}
			if (foundNestedContent) return Math.max(bodyIndentSize, defaultNestedIndentSize);
			else return defaultNestedIndentSize;
		}
		parseRstToAst(input, startingLineIdx) {
			const tokens = tokenizeInput(trimCommonIndent(input));
			return new RstParserState(this.opts, tokens, this._compiler, this.registrar, startingLineIdx).rootBodyNodes;
		}
		parseBodyNodes(indentSize, parentType, initNodes = []) {
			const nodes = [...initNodes];
			while (true) {
				const prevNode = nodes.at(-1);
				this.consumeAllNewLines();
				if (!this.canConsume()) break;
				if (parentType !== "Document" && this.peekTest(/^\.\.$/) && this.peekIsNewLine(1)) {
					this.consume();
					break;
				}
				if (parentType !== "Document" && this.peekIndentSize() < indentSize) break;
				const { node, shouldExitBody } = (() => {
					for (const parser of this._compiler.nodeParsers) {
						const node = parser.parse(this, indentSize, parentType, prevNode);
						if (node === null) continue;
						return {
							node,
							shouldExitBody: parser.onParseShouldExitBody
						};
					}
					throw new RstParserError(this, `Failed to find parser to parse token: "${this.peek()?.str ?? ""}"`);
				})();
				nodes.push(node);
				if (shouldExitBody) break;
			}
			return mergeSequentialLists(this._registrar, nodes);
		}
		parseBodyText(indentSize, parentType, lineRegex) {
			let bodyText = "";
			while (true) {
				if (lineRegex && !this.peekTest(lineRegex)) break;
				while (this.peekIsNewLine()) {
					bodyText += "\n";
					this.consume();
				}
				if (!this.canConsume()) break;
				if (parentType !== "Document" && this.peekTest(/^\.\.$/) && this.peekIsNewLine(1)) {
					this.consume();
					break;
				}
				if (parentType !== "Document" && this.peekIndentSize() < indentSize) break;
				const lineText = this.consume().str.substring(indentSize);
				bodyText += "\n" + lineText;
			}
			bodyText = bodyText.replace(/^\n+/, "");
			bodyText = bodyText.replace(/\n+$/, "");
			return bodyText;
		}
		/**
		* After consuming first line of any ExplicitMarkup, this returns a Paragraph containing
		* the first line and any subsequent continuous lines
		*/
		parseInitContentText(nestedBodyIndentSize, firstLineText, preserveLineBreaks = true) {
			const isSecondLineContinuingFirstLine = (() => {
				if (this.peekTest(fieldListItemRe)) return false;
				if (this.peekTest(/^ *\.\. +/)) return false;
				return this.peekIsContent();
			})();
			let bodyText = firstLineText;
			if (isSecondLineContinuingFirstLine) while (this.peekIsContent() && this.peekIsAtleastIndented(nestedBodyIndentSize)) {
				const lineText = this.consume().str.substring(nestedBodyIndentSize);
				if (preserveLineBreaks) bodyText += "\n" + lineText;
				else bodyText += lineText;
			}
			bodyText = bodyText.replace(/^\n+/, "");
			bodyText = bodyText.replace(/\n+$/, "");
			return bodyText;
		}
		parseInitContent(nestedBodyIndentSize, firstLineText, startLineIdx, preserveLineBreaks = true) {
			const bodyText = this.parseInitContentText(nestedBodyIndentSize, firstLineText, preserveLineBreaks);
			this.consumeAllNewLines();
			return this.parseRstToAst(bodyText, startLineIdx);
		}
		parseInlineNodes(input, source) {
			const parsedGroups = this.parseInlineNodesWithDelimiter(input, source);
			if (parsedGroups.length !== 1) throw new RstParserError(this, "Failed to parse without delimiter");
			return parsedGroups[0];
		}
		parseInlineNodesWithDelimiter(input, source, delimiter) {
			const parsedGroups = new Array();
			parsedGroups.push([]);
			const startRe = delimiter && delimiter.length > 1 ? new RegExp(`${this.getStartStringRe().source}|(?<delimiter>${delimiter})`, "g") : this.getStartStringRe();
			let consumedIdx = 0;
			while (consumedIdx < input.length) {
				startRe.lastIndex = consumedIdx;
				const startMatch = startRe.exec(input);
				if (!startMatch) break;
				const inlineTextIdx = startMatch.index + startMatch[0].length;
				const endStringSearchSpace = input.substring(inlineTextIdx);
				if (startMatch.index - consumedIdx > 0) {
					const precedingTextRaw = input.substring(consumedIdx, startMatch.index);
					const precedingTextTokens = this.parsePlaintextForUrls(precedingTextRaw, source);
					parsedGroups.at(-1)?.push(...precedingTextTokens);
					consumedIdx += precedingTextRaw.length;
				}
				const charBeforeStart = input[startMatch.index - 1];
				const charAfterStart = input[startMatch.index + startMatch[0].length];
				if (isMatchingQuotationMarks(charBeforeStart, charAfterStart)) {
					parsedGroups.at(-1)?.push(new RstText(this.registrar, source, startMatch[0]));
					consumedIdx += startMatch[0].length;
					continue;
				}
				if (startMatch.groups?.delimiter) {
					parsedGroups.push([]);
					consumedIdx += startMatch[0].length;
					continue;
				}
				const startString = startMatch?.groups?.startString;
				const rolePrefix = startMatch?.groups?.rolePrefix;
				const endMatch = this.getEndStringRe(startString).exec(endStringSearchSpace);
				if (!endMatch) {
					parsedGroups.at(-1)?.push(new RstText(this.registrar, source, startMatch[0]));
					consumedIdx += startMatch[0].length;
					continue;
				}
				const endString = endMatch?.groups?.endString;
				const roleSuffix = endMatch?.groups?.roleSuffix;
				const inlineTextRaw = endStringSearchSpace.substring(0, endMatch.index);
				switch (true) {
					case startString === "**" && endString === "**":
						parsedGroups.at(-1)?.push(new RstStrongEmphasis(this.registrar, source, inlineTextRaw));
						break;
					case startString === "*" && endString === "*":
						parsedGroups.at(-1)?.push(new RstEmphasis(this.registrar, source, inlineTextRaw));
						break;
					case startString === "``" && endString === "``":
						parsedGroups.at(-1)?.push(new RstInlineLiteral(this.registrar, source, inlineTextRaw));
						break;
					case startString === "`" && endString === "`" && this.isValidInterpretedText(inlineTextRaw, rolePrefix ?? roleSuffix): {
						const role = rolePrefix ?? roleSuffix ?? this.opts.defaultInterpretedTextRole;
						parsedGroups.at(-1)?.push(new RstInterpretedText(this.registrar, source, inlineTextRaw, role));
						break;
					}
					case startString === "|" && endString === "|":
						parsedGroups.at(-1)?.push(new RstSubstitutionRef(this.registrar, source, inlineTextRaw));
						break;
					case startString === "_`" && endString === "`":
						parsedGroups.at(-1)?.push(new RstInlineInternalTarget(this.registrar, source, inlineTextRaw));
						break;
					case startString === "[" && endString === "]_" && RstFootnoteRef.isValidText(inlineTextRaw):
						parsedGroups.at(-1)?.push(new RstFootnoteRef(this.registrar, source, inlineTextRaw));
						break;
					case startString === "[" && endString === "]_" && RstCitationRef.isValidText(inlineTextRaw):
						parsedGroups.at(-1)?.push(new RstCitationRef(this.registrar, source, inlineTextRaw));
						break;
					case startString === "`" && endString === "`_":
						parsedGroups.at(-1)?.push(new RstHyperlinkRef(this.registrar, source, inlineTextRaw, false));
						break;
					case startString === "`" && endString === "`__":
						parsedGroups.at(-1)?.push(new RstHyperlinkRef(this.registrar, source, inlineTextRaw, true));
						break;
					default:
						parsedGroups.at(-1)?.push(new RstText(this.registrar, source, startMatch[0]));
						consumedIdx += startMatch[0].length;
						continue;
				}
				consumedIdx = inlineTextIdx + endMatch.index + endMatch[0].length;
			}
			if (consumedIdx < input.length) {
				const followingTextRaw = input.substring(consumedIdx);
				const followingTextTokens = this.parsePlaintextForUrls(followingTextRaw, source);
				parsedGroups.at(-1)?.push(...followingTextTokens);
			}
			return parsedGroups.map((group) => mergeSequentialTextNodes(this.registrar, group));
		}
		parsePlaintextForUrls(plaintext, source) {
			const outputTokens = new Array();
			const escapedText = plaintext;
			let consumedIdx = 0;
			const hyperlinkReStr = `${this._inlineMarkupStartLookbehindReStr}(?:${standaloneHyperlinkRefReStr})${this._inlineMarkupEndLookaheadReStr}`;
			const hyperlinkRe = new RegExp(hyperlinkReStr, "g");
			while (consumedIdx < escapedText.length) {
				const urlMatch = hyperlinkRe.exec(escapedText);
				if (!urlMatch) break;
				const precedingTextLen = urlMatch.index - consumedIdx;
				if (precedingTextLen > 0) {
					const precedingText = escapedText.substring(consumedIdx, consumedIdx + precedingTextLen);
					outputTokens.push(new RstText(this.registrar, source, precedingText));
					consumedIdx += precedingText.length;
				}
				const isAnonymous = urlMatch.groups?.simpleNameTail === "__";
				const rawSimpleName = urlMatch.groups?.simpleName;
				const rawUrl = urlMatch.groups?.embedUrl ?? urlMatch.groups?.url;
				const rawEmail = urlMatch.groups?.embedEmail ?? urlMatch.groups?.email;
				const refTarget = rawSimpleName ?? rawUrl ?? rawEmail;
				if (!refTarget) throw new RstParserError(this, `Failed to parse url:${urlMatch[0]}`);
				outputTokens.push(new RstHyperlinkRef(this.registrar, source, refTarget, isAnonymous));
				consumedIdx += urlMatch[0].length;
			}
			if (consumedIdx < escapedText.length) {
				const followingText = escapedText.substring(consumedIdx);
				outputTokens.push(new RstText(this.registrar, source, followingText));
			}
			return outputTokens;
		}
		get _inlineMarkupStartLookbehindReStr() {
			if (this.opts.enableCharacterLevelInlineMarkup) return "";
			return "(?<=^|\\s|" + [
				"-",
				":",
				"/",
				"'",
				"\"",
				"<",
				"\\(",
				"\\[",
				"\\{"
			].join("|") + ")";
		}
		get _inlineMarkupEndLookaheadReStr() {
			if (this.opts.enableCharacterLevelInlineMarkup) return "";
			return "(?=$|\\s|" + [
				"-",
				"\\.",
				",",
				":",
				";",
				"!",
				"\\?",
				"\\/",
				"\\\\",
				"'",
				"\"",
				">",
				"\\)",
				"\\]",
				"\\}"
			].join("|") + ")";
		}
		getStartStringRe() {
			return new RegExp("(?<!(?<!\\\\)\\\\)" + this._inlineMarkupStartLookbehindReStr + `(?::(?<rolePrefix>${interpretedTextRoleRe.source}):)?(?<startString>\\*\\*|\\*|\`\`|\`|\\||_\`|\\[|\`)(?=\\S|\\\\\\s)`, "g");
		}
		getEndStringRe(startString) {
			let endStringReString;
			let isInlineLiteral = false;
			switch (startString) {
				case "*":
					endStringReString = "\\*";
					break;
				case "**":
					endStringReString = "\\*\\*";
					break;
				case "`":
					endStringReString = "`__?|`";
					break;
				case "``":
					endStringReString = "``";
					isInlineLiteral = true;
					break;
				case "|":
					endStringReString = "\\|";
					break;
				case "_`":
					endStringReString = "`";
					break;
				case "[":
					endStringReString = "\\]_";
					break;
				default: throw new RstParserError(this, `Unrecognized startString:${startString}`);
			}
			return new RegExp("(?<=\\S|\\\\\\s)" + (isInlineLiteral ? "" : "(?<!\\\\)") + "(?<endString>" + endStringReString + `)(?::(?<roleSuffix>${interpretedTextRoleRe.source}):)?` + this._inlineMarkupEndLookaheadReStr);
		}
		isValidInterpretedText(rawBodyText, role) {
			if (role === void 0) return true;
			for (const plugin of this._compiler.plugins) {
				const isValid = plugin.isValidInterpretedText?.(rawBodyText, role);
				if (typeof isValid === "boolean") return isValid;
			}
			return interpretedTextRoleRe.test(role);
		}
	};
	//#endregion
	//#region src/Generator/RstGeneratorOptions.ts
	var import_lodash_merge = /* @__PURE__ */ __toESM((/* @__PURE__ */ __commonJSMin(((exports, module) => {
		/**
		* Lodash (Custom Build) <https://lodash.com/>
		* Build: `lodash modularize exports="npm" -o ./`
		* Copyright OpenJS Foundation and other contributors <https://openjsf.org/>
		* Released under MIT license <https://lodash.com/license>
		* Based on Underscore.js 1.8.3 <http://underscorejs.org/LICENSE>
		* Copyright Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors
		*/
		/** Used as the size to enable large array optimizations. */
		var LARGE_ARRAY_SIZE = 200;
		/** Used to stand-in for `undefined` hash values. */
		var HASH_UNDEFINED = "__lodash_hash_undefined__";
		/** Used to detect hot functions by number of calls within a span of milliseconds. */
		var HOT_COUNT = 800, HOT_SPAN = 16;
		/** Used as references for various `Number` constants. */
		var MAX_SAFE_INTEGER = 9007199254740991;
		/** `Object#toString` result references. */
		var argsTag = "[object Arguments]", arrayTag = "[object Array]", asyncTag = "[object AsyncFunction]", boolTag = "[object Boolean]", dateTag = "[object Date]", errorTag = "[object Error]", funcTag = "[object Function]", genTag = "[object GeneratorFunction]", mapTag = "[object Map]", numberTag = "[object Number]", nullTag = "[object Null]", objectTag = "[object Object]", proxyTag = "[object Proxy]", regexpTag = "[object RegExp]", setTag = "[object Set]", stringTag = "[object String]", undefinedTag = "[object Undefined]", weakMapTag = "[object WeakMap]";
		var arrayBufferTag = "[object ArrayBuffer]", dataViewTag = "[object DataView]", float32Tag = "[object Float32Array]", float64Tag = "[object Float64Array]", int8Tag = "[object Int8Array]", int16Tag = "[object Int16Array]", int32Tag = "[object Int32Array]", uint8Tag = "[object Uint8Array]", uint8ClampedTag = "[object Uint8ClampedArray]", uint16Tag = "[object Uint16Array]", uint32Tag = "[object Uint32Array]";
		/**
		* Used to match `RegExp`
		* [syntax characters](http://ecma-international.org/ecma-262/7.0/#sec-patterns).
		*/
		var reRegExpChar = /[\\^$.*+?()[\]{}|]/g;
		/** Used to detect host constructors (Safari). */
		var reIsHostCtor = /^\[object .+?Constructor\]$/;
		/** Used to detect unsigned integer values. */
		var reIsUint = /^(?:0|[1-9]\d*)$/;
		/** Used to identify `toStringTag` values of typed arrays. */
		var typedArrayTags = {};
		typedArrayTags[float32Tag] = typedArrayTags[float64Tag] = typedArrayTags[int8Tag] = typedArrayTags[int16Tag] = typedArrayTags[int32Tag] = typedArrayTags[uint8Tag] = typedArrayTags[uint8ClampedTag] = typedArrayTags[uint16Tag] = typedArrayTags[uint32Tag] = true;
		typedArrayTags[argsTag] = typedArrayTags[arrayTag] = typedArrayTags[arrayBufferTag] = typedArrayTags[boolTag] = typedArrayTags[dataViewTag] = typedArrayTags[dateTag] = typedArrayTags[errorTag] = typedArrayTags[funcTag] = typedArrayTags[mapTag] = typedArrayTags[numberTag] = typedArrayTags[objectTag] = typedArrayTags[regexpTag] = typedArrayTags[setTag] = typedArrayTags[stringTag] = typedArrayTags[weakMapTag] = false;
		/** Detect free variable `global` from Node.js. */
		var freeGlobal = typeof global == "object" && global && global.Object === Object && global;
		/** Detect free variable `self`. */
		var freeSelf = typeof self == "object" && self && self.Object === Object && self;
		/** Used as a reference to the global object. */
		var root = freeGlobal || freeSelf || Function("return this")();
		/** Detect free variable `exports`. */
		var freeExports = typeof exports == "object" && exports && !exports.nodeType && exports;
		/** Detect free variable `module`. */
		var freeModule = freeExports && typeof module == "object" && module && !module.nodeType && module;
		/** Detect the popular CommonJS extension `module.exports`. */
		var moduleExports = freeModule && freeModule.exports === freeExports;
		/** Detect free variable `process` from Node.js. */
		var freeProcess = moduleExports && freeGlobal.process;
		/** Used to access faster Node.js helpers. */
		var nodeUtil = function() {
			try {
				var types = freeModule && freeModule.require && freeModule.require("util").types;
				if (types) return types;
				return freeProcess && freeProcess.binding && freeProcess.binding("util");
			} catch (e) {}
		}();
		var nodeIsTypedArray = nodeUtil && nodeUtil.isTypedArray;
		/**
		* A faster alternative to `Function#apply`, this function invokes `func`
		* with the `this` binding of `thisArg` and the arguments of `args`.
		*
		* @private
		* @param {Function} func The function to invoke.
		* @param {*} thisArg The `this` binding of `func`.
		* @param {Array} args The arguments to invoke `func` with.
		* @returns {*} Returns the result of `func`.
		*/
		function apply(func, thisArg, args) {
			switch (args.length) {
				case 0: return func.call(thisArg);
				case 1: return func.call(thisArg, args[0]);
				case 2: return func.call(thisArg, args[0], args[1]);
				case 3: return func.call(thisArg, args[0], args[1], args[2]);
			}
			return func.apply(thisArg, args);
		}
		/**
		* The base implementation of `_.times` without support for iteratee shorthands
		* or max array length checks.
		*
		* @private
		* @param {number} n The number of times to invoke `iteratee`.
		* @param {Function} iteratee The function invoked per iteration.
		* @returns {Array} Returns the array of results.
		*/
		function baseTimes(n, iteratee) {
			var index = -1, result = Array(n);
			while (++index < n) result[index] = iteratee(index);
			return result;
		}
		/**
		* The base implementation of `_.unary` without support for storing metadata.
		*
		* @private
		* @param {Function} func The function to cap arguments for.
		* @returns {Function} Returns the new capped function.
		*/
		function baseUnary(func) {
			return function(value) {
				return func(value);
			};
		}
		/**
		* Gets the value at `key` of `object`.
		*
		* @private
		* @param {Object} [object] The object to query.
		* @param {string} key The key of the property to get.
		* @returns {*} Returns the property value.
		*/
		function getValue(object, key) {
			return object == null ? void 0 : object[key];
		}
		/**
		* Creates a unary function that invokes `func` with its argument transformed.
		*
		* @private
		* @param {Function} func The function to wrap.
		* @param {Function} transform The argument transform.
		* @returns {Function} Returns the new function.
		*/
		function overArg(func, transform) {
			return function(arg) {
				return func(transform(arg));
			};
		}
		/** Used for built-in method references. */
		var arrayProto = Array.prototype, funcProto = Function.prototype, objectProto = Object.prototype;
		/** Used to detect overreaching core-js shims. */
		var coreJsData = root["__core-js_shared__"];
		/** Used to resolve the decompiled source of functions. */
		var funcToString = funcProto.toString;
		/** Used to check objects for own properties. */
		var hasOwnProperty = objectProto.hasOwnProperty;
		/** Used to detect methods masquerading as native. */
		var maskSrcKey = function() {
			var uid = /[^.]+$/.exec(coreJsData && coreJsData.keys && coreJsData.keys.IE_PROTO || "");
			return uid ? "Symbol(src)_1." + uid : "";
		}();
		/**
		* Used to resolve the
		* [`toStringTag`](http://ecma-international.org/ecma-262/7.0/#sec-object.prototype.tostring)
		* of values.
		*/
		var nativeObjectToString = objectProto.toString;
		/** Used to infer the `Object` constructor. */
		var objectCtorString = funcToString.call(Object);
		/** Used to detect if a method is native. */
		var reIsNative = RegExp("^" + funcToString.call(hasOwnProperty).replace(reRegExpChar, "\\$&").replace(/hasOwnProperty|(function).*?(?=\\\()| for .+?(?=\\\])/g, "$1.*?") + "$");
		/** Built-in value references. */
		var Buffer = moduleExports ? root.Buffer : void 0, Symbol = root.Symbol, Uint8Array = root.Uint8Array, allocUnsafe = Buffer ? Buffer.allocUnsafe : void 0, getPrototype = overArg(Object.getPrototypeOf, Object), objectCreate = Object.create, propertyIsEnumerable = objectProto.propertyIsEnumerable, splice = arrayProto.splice, symToStringTag = Symbol ? Symbol.toStringTag : void 0;
		var defineProperty = function() {
			try {
				var func = getNative(Object, "defineProperty");
				func({}, "", {});
				return func;
			} catch (e) {}
		}();
		var nativeIsBuffer = Buffer ? Buffer.isBuffer : void 0, nativeMax = Math.max, nativeNow = Date.now;
		var Map = getNative(root, "Map"), nativeCreate = getNative(Object, "create");
		/**
		* The base implementation of `_.create` without support for assigning
		* properties to the created object.
		*
		* @private
		* @param {Object} proto The object to inherit from.
		* @returns {Object} Returns the new object.
		*/
		var baseCreate = function() {
			function object() {}
			return function(proto) {
				if (!isObject(proto)) return {};
				if (objectCreate) return objectCreate(proto);
				object.prototype = proto;
				var result = new object();
				object.prototype = void 0;
				return result;
			};
		}();
		/**
		* Creates a hash object.
		*
		* @private
		* @constructor
		* @param {Array} [entries] The key-value pairs to cache.
		*/
		function Hash(entries) {
			var index = -1, length = entries == null ? 0 : entries.length;
			this.clear();
			while (++index < length) {
				var entry = entries[index];
				this.set(entry[0], entry[1]);
			}
		}
		/**
		* Removes all key-value entries from the hash.
		*
		* @private
		* @name clear
		* @memberOf Hash
		*/
		function hashClear() {
			this.__data__ = nativeCreate ? nativeCreate(null) : {};
			this.size = 0;
		}
		/**
		* Removes `key` and its value from the hash.
		*
		* @private
		* @name delete
		* @memberOf Hash
		* @param {Object} hash The hash to modify.
		* @param {string} key The key of the value to remove.
		* @returns {boolean} Returns `true` if the entry was removed, else `false`.
		*/
		function hashDelete(key) {
			var result = this.has(key) && delete this.__data__[key];
			this.size -= result ? 1 : 0;
			return result;
		}
		/**
		* Gets the hash value for `key`.
		*
		* @private
		* @name get
		* @memberOf Hash
		* @param {string} key The key of the value to get.
		* @returns {*} Returns the entry value.
		*/
		function hashGet(key) {
			var data = this.__data__;
			if (nativeCreate) {
				var result = data[key];
				return result === HASH_UNDEFINED ? void 0 : result;
			}
			return hasOwnProperty.call(data, key) ? data[key] : void 0;
		}
		/**
		* Checks if a hash value for `key` exists.
		*
		* @private
		* @name has
		* @memberOf Hash
		* @param {string} key The key of the entry to check.
		* @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
		*/
		function hashHas(key) {
			var data = this.__data__;
			return nativeCreate ? data[key] !== void 0 : hasOwnProperty.call(data, key);
		}
		/**
		* Sets the hash `key` to `value`.
		*
		* @private
		* @name set
		* @memberOf Hash
		* @param {string} key The key of the value to set.
		* @param {*} value The value to set.
		* @returns {Object} Returns the hash instance.
		*/
		function hashSet(key, value) {
			var data = this.__data__;
			this.size += this.has(key) ? 0 : 1;
			data[key] = nativeCreate && value === void 0 ? HASH_UNDEFINED : value;
			return this;
		}
		Hash.prototype.clear = hashClear;
		Hash.prototype["delete"] = hashDelete;
		Hash.prototype.get = hashGet;
		Hash.prototype.has = hashHas;
		Hash.prototype.set = hashSet;
		/**
		* Creates an list cache object.
		*
		* @private
		* @constructor
		* @param {Array} [entries] The key-value pairs to cache.
		*/
		function ListCache(entries) {
			var index = -1, length = entries == null ? 0 : entries.length;
			this.clear();
			while (++index < length) {
				var entry = entries[index];
				this.set(entry[0], entry[1]);
			}
		}
		/**
		* Removes all key-value entries from the list cache.
		*
		* @private
		* @name clear
		* @memberOf ListCache
		*/
		function listCacheClear() {
			this.__data__ = [];
			this.size = 0;
		}
		/**
		* Removes `key` and its value from the list cache.
		*
		* @private
		* @name delete
		* @memberOf ListCache
		* @param {string} key The key of the value to remove.
		* @returns {boolean} Returns `true` if the entry was removed, else `false`.
		*/
		function listCacheDelete(key) {
			var data = this.__data__, index = assocIndexOf(data, key);
			if (index < 0) return false;
			if (index == data.length - 1) data.pop();
			else splice.call(data, index, 1);
			--this.size;
			return true;
		}
		/**
		* Gets the list cache value for `key`.
		*
		* @private
		* @name get
		* @memberOf ListCache
		* @param {string} key The key of the value to get.
		* @returns {*} Returns the entry value.
		*/
		function listCacheGet(key) {
			var data = this.__data__, index = assocIndexOf(data, key);
			return index < 0 ? void 0 : data[index][1];
		}
		/**
		* Checks if a list cache value for `key` exists.
		*
		* @private
		* @name has
		* @memberOf ListCache
		* @param {string} key The key of the entry to check.
		* @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
		*/
		function listCacheHas(key) {
			return assocIndexOf(this.__data__, key) > -1;
		}
		/**
		* Sets the list cache `key` to `value`.
		*
		* @private
		* @name set
		* @memberOf ListCache
		* @param {string} key The key of the value to set.
		* @param {*} value The value to set.
		* @returns {Object} Returns the list cache instance.
		*/
		function listCacheSet(key, value) {
			var data = this.__data__, index = assocIndexOf(data, key);
			if (index < 0) {
				++this.size;
				data.push([key, value]);
			} else data[index][1] = value;
			return this;
		}
		ListCache.prototype.clear = listCacheClear;
		ListCache.prototype["delete"] = listCacheDelete;
		ListCache.prototype.get = listCacheGet;
		ListCache.prototype.has = listCacheHas;
		ListCache.prototype.set = listCacheSet;
		/**
		* Creates a map cache object to store key-value pairs.
		*
		* @private
		* @constructor
		* @param {Array} [entries] The key-value pairs to cache.
		*/
		function MapCache(entries) {
			var index = -1, length = entries == null ? 0 : entries.length;
			this.clear();
			while (++index < length) {
				var entry = entries[index];
				this.set(entry[0], entry[1]);
			}
		}
		/**
		* Removes all key-value entries from the map.
		*
		* @private
		* @name clear
		* @memberOf MapCache
		*/
		function mapCacheClear() {
			this.size = 0;
			this.__data__ = {
				"hash": new Hash(),
				"map": new (Map || ListCache)(),
				"string": new Hash()
			};
		}
		/**
		* Removes `key` and its value from the map.
		*
		* @private
		* @name delete
		* @memberOf MapCache
		* @param {string} key The key of the value to remove.
		* @returns {boolean} Returns `true` if the entry was removed, else `false`.
		*/
		function mapCacheDelete(key) {
			var result = getMapData(this, key)["delete"](key);
			this.size -= result ? 1 : 0;
			return result;
		}
		/**
		* Gets the map value for `key`.
		*
		* @private
		* @name get
		* @memberOf MapCache
		* @param {string} key The key of the value to get.
		* @returns {*} Returns the entry value.
		*/
		function mapCacheGet(key) {
			return getMapData(this, key).get(key);
		}
		/**
		* Checks if a map value for `key` exists.
		*
		* @private
		* @name has
		* @memberOf MapCache
		* @param {string} key The key of the entry to check.
		* @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
		*/
		function mapCacheHas(key) {
			return getMapData(this, key).has(key);
		}
		/**
		* Sets the map `key` to `value`.
		*
		* @private
		* @name set
		* @memberOf MapCache
		* @param {string} key The key of the value to set.
		* @param {*} value The value to set.
		* @returns {Object} Returns the map cache instance.
		*/
		function mapCacheSet(key, value) {
			var data = getMapData(this, key), size = data.size;
			data.set(key, value);
			this.size += data.size == size ? 0 : 1;
			return this;
		}
		MapCache.prototype.clear = mapCacheClear;
		MapCache.prototype["delete"] = mapCacheDelete;
		MapCache.prototype.get = mapCacheGet;
		MapCache.prototype.has = mapCacheHas;
		MapCache.prototype.set = mapCacheSet;
		/**
		* Creates a stack cache object to store key-value pairs.
		*
		* @private
		* @constructor
		* @param {Array} [entries] The key-value pairs to cache.
		*/
		function Stack(entries) {
			this.size = (this.__data__ = new ListCache(entries)).size;
		}
		/**
		* Removes all key-value entries from the stack.
		*
		* @private
		* @name clear
		* @memberOf Stack
		*/
		function stackClear() {
			this.__data__ = new ListCache();
			this.size = 0;
		}
		/**
		* Removes `key` and its value from the stack.
		*
		* @private
		* @name delete
		* @memberOf Stack
		* @param {string} key The key of the value to remove.
		* @returns {boolean} Returns `true` if the entry was removed, else `false`.
		*/
		function stackDelete(key) {
			var data = this.__data__, result = data["delete"](key);
			this.size = data.size;
			return result;
		}
		/**
		* Gets the stack value for `key`.
		*
		* @private
		* @name get
		* @memberOf Stack
		* @param {string} key The key of the value to get.
		* @returns {*} Returns the entry value.
		*/
		function stackGet(key) {
			return this.__data__.get(key);
		}
		/**
		* Checks if a stack value for `key` exists.
		*
		* @private
		* @name has
		* @memberOf Stack
		* @param {string} key The key of the entry to check.
		* @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
		*/
		function stackHas(key) {
			return this.__data__.has(key);
		}
		/**
		* Sets the stack `key` to `value`.
		*
		* @private
		* @name set
		* @memberOf Stack
		* @param {string} key The key of the value to set.
		* @param {*} value The value to set.
		* @returns {Object} Returns the stack cache instance.
		*/
		function stackSet(key, value) {
			var data = this.__data__;
			if (data instanceof ListCache) {
				var pairs = data.__data__;
				if (!Map || pairs.length < LARGE_ARRAY_SIZE - 1) {
					pairs.push([key, value]);
					this.size = ++data.size;
					return this;
				}
				data = this.__data__ = new MapCache(pairs);
			}
			data.set(key, value);
			this.size = data.size;
			return this;
		}
		Stack.prototype.clear = stackClear;
		Stack.prototype["delete"] = stackDelete;
		Stack.prototype.get = stackGet;
		Stack.prototype.has = stackHas;
		Stack.prototype.set = stackSet;
		/**
		* Creates an array of the enumerable property names of the array-like `value`.
		*
		* @private
		* @param {*} value The value to query.
		* @param {boolean} inherited Specify returning inherited property names.
		* @returns {Array} Returns the array of property names.
		*/
		function arrayLikeKeys(value, inherited) {
			var isArr = isArray(value), isArg = !isArr && isArguments(value), isBuff = !isArr && !isArg && isBuffer(value), isType = !isArr && !isArg && !isBuff && isTypedArray(value), skipIndexes = isArr || isArg || isBuff || isType, result = skipIndexes ? baseTimes(value.length, String) : [], length = result.length;
			for (var key in value) if ((inherited || hasOwnProperty.call(value, key)) && !(skipIndexes && (key == "length" || isBuff && (key == "offset" || key == "parent") || isType && (key == "buffer" || key == "byteLength" || key == "byteOffset") || isIndex(key, length)))) result.push(key);
			return result;
		}
		/**
		* This function is like `assignValue` except that it doesn't assign
		* `undefined` values.
		*
		* @private
		* @param {Object} object The object to modify.
		* @param {string} key The key of the property to assign.
		* @param {*} value The value to assign.
		*/
		function assignMergeValue(object, key, value) {
			if (value !== void 0 && !eq(object[key], value) || value === void 0 && !(key in object)) baseAssignValue(object, key, value);
		}
		/**
		* Assigns `value` to `key` of `object` if the existing value is not equivalent
		* using [`SameValueZero`](http://ecma-international.org/ecma-262/7.0/#sec-samevaluezero)
		* for equality comparisons.
		*
		* @private
		* @param {Object} object The object to modify.
		* @param {string} key The key of the property to assign.
		* @param {*} value The value to assign.
		*/
		function assignValue(object, key, value) {
			var objValue = object[key];
			if (!(hasOwnProperty.call(object, key) && eq(objValue, value)) || value === void 0 && !(key in object)) baseAssignValue(object, key, value);
		}
		/**
		* Gets the index at which the `key` is found in `array` of key-value pairs.
		*
		* @private
		* @param {Array} array The array to inspect.
		* @param {*} key The key to search for.
		* @returns {number} Returns the index of the matched value, else `-1`.
		*/
		function assocIndexOf(array, key) {
			var length = array.length;
			while (length--) if (eq(array[length][0], key)) return length;
			return -1;
		}
		/**
		* The base implementation of `assignValue` and `assignMergeValue` without
		* value checks.
		*
		* @private
		* @param {Object} object The object to modify.
		* @param {string} key The key of the property to assign.
		* @param {*} value The value to assign.
		*/
		function baseAssignValue(object, key, value) {
			if (key == "__proto__" && defineProperty) defineProperty(object, key, {
				"configurable": true,
				"enumerable": true,
				"value": value,
				"writable": true
			});
			else object[key] = value;
		}
		/**
		* The base implementation of `baseForOwn` which iterates over `object`
		* properties returned by `keysFunc` and invokes `iteratee` for each property.
		* Iteratee functions may exit iteration early by explicitly returning `false`.
		*
		* @private
		* @param {Object} object The object to iterate over.
		* @param {Function} iteratee The function invoked per iteration.
		* @param {Function} keysFunc The function to get the keys of `object`.
		* @returns {Object} Returns `object`.
		*/
		var baseFor = createBaseFor();
		/**
		* The base implementation of `getTag` without fallbacks for buggy environments.
		*
		* @private
		* @param {*} value The value to query.
		* @returns {string} Returns the `toStringTag`.
		*/
		function baseGetTag(value) {
			if (value == null) return value === void 0 ? undefinedTag : nullTag;
			return symToStringTag && symToStringTag in Object(value) ? getRawTag(value) : objectToString(value);
		}
		/**
		* The base implementation of `_.isArguments`.
		*
		* @private
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is an `arguments` object,
		*/
		function baseIsArguments(value) {
			return isObjectLike(value) && baseGetTag(value) == argsTag;
		}
		/**
		* The base implementation of `_.isNative` without bad shim checks.
		*
		* @private
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is a native function,
		*  else `false`.
		*/
		function baseIsNative(value) {
			if (!isObject(value) || isMasked(value)) return false;
			return (isFunction(value) ? reIsNative : reIsHostCtor).test(toSource(value));
		}
		/**
		* The base implementation of `_.isTypedArray` without Node.js optimizations.
		*
		* @private
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is a typed array, else `false`.
		*/
		function baseIsTypedArray(value) {
			return isObjectLike(value) && isLength(value.length) && !!typedArrayTags[baseGetTag(value)];
		}
		/**
		* The base implementation of `_.keysIn` which doesn't treat sparse arrays as dense.
		*
		* @private
		* @param {Object} object The object to query.
		* @returns {Array} Returns the array of property names.
		*/
		function baseKeysIn(object) {
			if (!isObject(object)) return nativeKeysIn(object);
			var isProto = isPrototype(object), result = [];
			for (var key in object) if (!(key == "constructor" && (isProto || !hasOwnProperty.call(object, key)))) result.push(key);
			return result;
		}
		/**
		* The base implementation of `_.merge` without support for multiple sources.
		*
		* @private
		* @param {Object} object The destination object.
		* @param {Object} source The source object.
		* @param {number} srcIndex The index of `source`.
		* @param {Function} [customizer] The function to customize merged values.
		* @param {Object} [stack] Tracks traversed source values and their merged
		*  counterparts.
		*/
		function baseMerge(object, source, srcIndex, customizer, stack) {
			if (object === source) return;
			baseFor(source, function(srcValue, key) {
				stack || (stack = new Stack());
				if (isObject(srcValue)) baseMergeDeep(object, source, key, srcIndex, baseMerge, customizer, stack);
				else {
					var newValue = customizer ? customizer(safeGet(object, key), srcValue, key + "", object, source, stack) : void 0;
					if (newValue === void 0) newValue = srcValue;
					assignMergeValue(object, key, newValue);
				}
			}, keysIn);
		}
		/**
		* A specialized version of `baseMerge` for arrays and objects which performs
		* deep merges and tracks traversed objects enabling objects with circular
		* references to be merged.
		*
		* @private
		* @param {Object} object The destination object.
		* @param {Object} source The source object.
		* @param {string} key The key of the value to merge.
		* @param {number} srcIndex The index of `source`.
		* @param {Function} mergeFunc The function to merge values.
		* @param {Function} [customizer] The function to customize assigned values.
		* @param {Object} [stack] Tracks traversed source values and their merged
		*  counterparts.
		*/
		function baseMergeDeep(object, source, key, srcIndex, mergeFunc, customizer, stack) {
			var objValue = safeGet(object, key), srcValue = safeGet(source, key), stacked = stack.get(srcValue);
			if (stacked) {
				assignMergeValue(object, key, stacked);
				return;
			}
			var newValue = customizer ? customizer(objValue, srcValue, key + "", object, source, stack) : void 0;
			var isCommon = newValue === void 0;
			if (isCommon) {
				var isArr = isArray(srcValue), isBuff = !isArr && isBuffer(srcValue), isTyped = !isArr && !isBuff && isTypedArray(srcValue);
				newValue = srcValue;
				if (isArr || isBuff || isTyped) if (isArray(objValue)) newValue = objValue;
				else if (isArrayLikeObject(objValue)) newValue = copyArray(objValue);
				else if (isBuff) {
					isCommon = false;
					newValue = cloneBuffer(srcValue, true);
				} else if (isTyped) {
					isCommon = false;
					newValue = cloneTypedArray(srcValue, true);
				} else newValue = [];
				else if (isPlainObject(srcValue) || isArguments(srcValue)) {
					newValue = objValue;
					if (isArguments(objValue)) newValue = toPlainObject(objValue);
					else if (!isObject(objValue) || isFunction(objValue)) newValue = initCloneObject(srcValue);
				} else isCommon = false;
			}
			if (isCommon) {
				stack.set(srcValue, newValue);
				mergeFunc(newValue, srcValue, srcIndex, customizer, stack);
				stack["delete"](srcValue);
			}
			assignMergeValue(object, key, newValue);
		}
		/**
		* The base implementation of `_.rest` which doesn't validate or coerce arguments.
		*
		* @private
		* @param {Function} func The function to apply a rest parameter to.
		* @param {number} [start=func.length-1] The start position of the rest parameter.
		* @returns {Function} Returns the new function.
		*/
		function baseRest(func, start) {
			return setToString(overRest(func, start, identity), func + "");
		}
		/**
		* The base implementation of `setToString` without support for hot loop shorting.
		*
		* @private
		* @param {Function} func The function to modify.
		* @param {Function} string The `toString` result.
		* @returns {Function} Returns `func`.
		*/
		var baseSetToString = !defineProperty ? identity : function(func, string) {
			return defineProperty(func, "toString", {
				"configurable": true,
				"enumerable": false,
				"value": constant(string),
				"writable": true
			});
		};
		/**
		* Creates a clone of  `buffer`.
		*
		* @private
		* @param {Buffer} buffer The buffer to clone.
		* @param {boolean} [isDeep] Specify a deep clone.
		* @returns {Buffer} Returns the cloned buffer.
		*/
		function cloneBuffer(buffer, isDeep) {
			if (isDeep) return buffer.slice();
			var length = buffer.length, result = allocUnsafe ? allocUnsafe(length) : new buffer.constructor(length);
			buffer.copy(result);
			return result;
		}
		/**
		* Creates a clone of `arrayBuffer`.
		*
		* @private
		* @param {ArrayBuffer} arrayBuffer The array buffer to clone.
		* @returns {ArrayBuffer} Returns the cloned array buffer.
		*/
		function cloneArrayBuffer(arrayBuffer) {
			var result = new arrayBuffer.constructor(arrayBuffer.byteLength);
			new Uint8Array(result).set(new Uint8Array(arrayBuffer));
			return result;
		}
		/**
		* Creates a clone of `typedArray`.
		*
		* @private
		* @param {Object} typedArray The typed array to clone.
		* @param {boolean} [isDeep] Specify a deep clone.
		* @returns {Object} Returns the cloned typed array.
		*/
		function cloneTypedArray(typedArray, isDeep) {
			var buffer = isDeep ? cloneArrayBuffer(typedArray.buffer) : typedArray.buffer;
			return new typedArray.constructor(buffer, typedArray.byteOffset, typedArray.length);
		}
		/**
		* Copies the values of `source` to `array`.
		*
		* @private
		* @param {Array} source The array to copy values from.
		* @param {Array} [array=[]] The array to copy values to.
		* @returns {Array} Returns `array`.
		*/
		function copyArray(source, array) {
			var index = -1, length = source.length;
			array || (array = Array(length));
			while (++index < length) array[index] = source[index];
			return array;
		}
		/**
		* Copies properties of `source` to `object`.
		*
		* @private
		* @param {Object} source The object to copy properties from.
		* @param {Array} props The property identifiers to copy.
		* @param {Object} [object={}] The object to copy properties to.
		* @param {Function} [customizer] The function to customize copied values.
		* @returns {Object} Returns `object`.
		*/
		function copyObject(source, props, object, customizer) {
			var isNew = !object;
			object || (object = {});
			var index = -1, length = props.length;
			while (++index < length) {
				var key = props[index];
				var newValue = customizer ? customizer(object[key], source[key], key, object, source) : void 0;
				if (newValue === void 0) newValue = source[key];
				if (isNew) baseAssignValue(object, key, newValue);
				else assignValue(object, key, newValue);
			}
			return object;
		}
		/**
		* Creates a function like `_.assign`.
		*
		* @private
		* @param {Function} assigner The function to assign values.
		* @returns {Function} Returns the new assigner function.
		*/
		function createAssigner(assigner) {
			return baseRest(function(object, sources) {
				var index = -1, length = sources.length, customizer = length > 1 ? sources[length - 1] : void 0, guard = length > 2 ? sources[2] : void 0;
				customizer = assigner.length > 3 && typeof customizer == "function" ? (length--, customizer) : void 0;
				if (guard && isIterateeCall(sources[0], sources[1], guard)) {
					customizer = length < 3 ? void 0 : customizer;
					length = 1;
				}
				object = Object(object);
				while (++index < length) {
					var source = sources[index];
					if (source) assigner(object, source, index, customizer);
				}
				return object;
			});
		}
		/**
		* Creates a base function for methods like `_.forIn` and `_.forOwn`.
		*
		* @private
		* @param {boolean} [fromRight] Specify iterating from right to left.
		* @returns {Function} Returns the new base function.
		*/
		function createBaseFor(fromRight) {
			return function(object, iteratee, keysFunc) {
				var index = -1, iterable = Object(object), props = keysFunc(object), length = props.length;
				while (length--) {
					var key = props[fromRight ? length : ++index];
					if (iteratee(iterable[key], key, iterable) === false) break;
				}
				return object;
			};
		}
		/**
		* Gets the data for `map`.
		*
		* @private
		* @param {Object} map The map to query.
		* @param {string} key The reference key.
		* @returns {*} Returns the map data.
		*/
		function getMapData(map, key) {
			var data = map.__data__;
			return isKeyable(key) ? data[typeof key == "string" ? "string" : "hash"] : data.map;
		}
		/**
		* Gets the native function at `key` of `object`.
		*
		* @private
		* @param {Object} object The object to query.
		* @param {string} key The key of the method to get.
		* @returns {*} Returns the function if it's native, else `undefined`.
		*/
		function getNative(object, key) {
			var value = getValue(object, key);
			return baseIsNative(value) ? value : void 0;
		}
		/**
		* A specialized version of `baseGetTag` which ignores `Symbol.toStringTag` values.
		*
		* @private
		* @param {*} value The value to query.
		* @returns {string} Returns the raw `toStringTag`.
		*/
		function getRawTag(value) {
			var isOwn = hasOwnProperty.call(value, symToStringTag), tag = value[symToStringTag];
			try {
				value[symToStringTag] = void 0;
				var unmasked = true;
			} catch (e) {}
			var result = nativeObjectToString.call(value);
			if (unmasked) if (isOwn) value[symToStringTag] = tag;
			else delete value[symToStringTag];
			return result;
		}
		/**
		* Initializes an object clone.
		*
		* @private
		* @param {Object} object The object to clone.
		* @returns {Object} Returns the initialized clone.
		*/
		function initCloneObject(object) {
			return typeof object.constructor == "function" && !isPrototype(object) ? baseCreate(getPrototype(object)) : {};
		}
		/**
		* Checks if `value` is a valid array-like index.
		*
		* @private
		* @param {*} value The value to check.
		* @param {number} [length=MAX_SAFE_INTEGER] The upper bounds of a valid index.
		* @returns {boolean} Returns `true` if `value` is a valid index, else `false`.
		*/
		function isIndex(value, length) {
			var type = typeof value;
			length = length == null ? MAX_SAFE_INTEGER : length;
			return !!length && (type == "number" || type != "symbol" && reIsUint.test(value)) && value > -1 && value % 1 == 0 && value < length;
		}
		/**
		* Checks if the given arguments are from an iteratee call.
		*
		* @private
		* @param {*} value The potential iteratee value argument.
		* @param {*} index The potential iteratee index or key argument.
		* @param {*} object The potential iteratee object argument.
		* @returns {boolean} Returns `true` if the arguments are from an iteratee call,
		*  else `false`.
		*/
		function isIterateeCall(value, index, object) {
			if (!isObject(object)) return false;
			var type = typeof index;
			if (type == "number" ? isArrayLike(object) && isIndex(index, object.length) : type == "string" && index in object) return eq(object[index], value);
			return false;
		}
		/**
		* Checks if `value` is suitable for use as unique object key.
		*
		* @private
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is suitable, else `false`.
		*/
		function isKeyable(value) {
			var type = typeof value;
			return type == "string" || type == "number" || type == "symbol" || type == "boolean" ? value !== "__proto__" : value === null;
		}
		/**
		* Checks if `func` has its source masked.
		*
		* @private
		* @param {Function} func The function to check.
		* @returns {boolean} Returns `true` if `func` is masked, else `false`.
		*/
		function isMasked(func) {
			return !!maskSrcKey && maskSrcKey in func;
		}
		/**
		* Checks if `value` is likely a prototype object.
		*
		* @private
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is a prototype, else `false`.
		*/
		function isPrototype(value) {
			var Ctor = value && value.constructor;
			return value === (typeof Ctor == "function" && Ctor.prototype || objectProto);
		}
		/**
		* This function is like
		* [`Object.keys`](http://ecma-international.org/ecma-262/7.0/#sec-object.keys)
		* except that it includes inherited enumerable properties.
		*
		* @private
		* @param {Object} object The object to query.
		* @returns {Array} Returns the array of property names.
		*/
		function nativeKeysIn(object) {
			var result = [];
			if (object != null) for (var key in Object(object)) result.push(key);
			return result;
		}
		/**
		* Converts `value` to a string using `Object.prototype.toString`.
		*
		* @private
		* @param {*} value The value to convert.
		* @returns {string} Returns the converted string.
		*/
		function objectToString(value) {
			return nativeObjectToString.call(value);
		}
		/**
		* A specialized version of `baseRest` which transforms the rest array.
		*
		* @private
		* @param {Function} func The function to apply a rest parameter to.
		* @param {number} [start=func.length-1] The start position of the rest parameter.
		* @param {Function} transform The rest array transform.
		* @returns {Function} Returns the new function.
		*/
		function overRest(func, start, transform) {
			start = nativeMax(start === void 0 ? func.length - 1 : start, 0);
			return function() {
				var args = arguments, index = -1, length = nativeMax(args.length - start, 0), array = Array(length);
				while (++index < length) array[index] = args[start + index];
				index = -1;
				var otherArgs = Array(start + 1);
				while (++index < start) otherArgs[index] = args[index];
				otherArgs[start] = transform(array);
				return apply(func, this, otherArgs);
			};
		}
		/**
		* Gets the value at `key`, unless `key` is "__proto__" or "constructor".
		*
		* @private
		* @param {Object} object The object to query.
		* @param {string} key The key of the property to get.
		* @returns {*} Returns the property value.
		*/
		function safeGet(object, key) {
			if (key === "constructor" && typeof object[key] === "function") return;
			if (key == "__proto__") return;
			return object[key];
		}
		/**
		* Sets the `toString` method of `func` to return `string`.
		*
		* @private
		* @param {Function} func The function to modify.
		* @param {Function} string The `toString` result.
		* @returns {Function} Returns `func`.
		*/
		var setToString = shortOut(baseSetToString);
		/**
		* Creates a function that'll short out and invoke `identity` instead
		* of `func` when it's called `HOT_COUNT` or more times in `HOT_SPAN`
		* milliseconds.
		*
		* @private
		* @param {Function} func The function to restrict.
		* @returns {Function} Returns the new shortable function.
		*/
		function shortOut(func) {
			var count = 0, lastCalled = 0;
			return function() {
				var stamp = nativeNow(), remaining = HOT_SPAN - (stamp - lastCalled);
				lastCalled = stamp;
				if (remaining > 0) {
					if (++count >= HOT_COUNT) return arguments[0];
				} else count = 0;
				return func.apply(void 0, arguments);
			};
		}
		/**
		* Converts `func` to its source code.
		*
		* @private
		* @param {Function} func The function to convert.
		* @returns {string} Returns the source code.
		*/
		function toSource(func) {
			if (func != null) {
				try {
					return funcToString.call(func);
				} catch (e) {}
				try {
					return func + "";
				} catch (e) {}
			}
			return "";
		}
		/**
		* Performs a
		* [`SameValueZero`](http://ecma-international.org/ecma-262/7.0/#sec-samevaluezero)
		* comparison between two values to determine if they are equivalent.
		*
		* @static
		* @memberOf _
		* @since 4.0.0
		* @category Lang
		* @param {*} value The value to compare.
		* @param {*} other The other value to compare.
		* @returns {boolean} Returns `true` if the values are equivalent, else `false`.
		* @example
		*
		* var object = { 'a': 1 };
		* var other = { 'a': 1 };
		*
		* _.eq(object, object);
		* // => true
		*
		* _.eq(object, other);
		* // => false
		*
		* _.eq('a', 'a');
		* // => true
		*
		* _.eq('a', Object('a'));
		* // => false
		*
		* _.eq(NaN, NaN);
		* // => true
		*/
		function eq(value, other) {
			return value === other || value !== value && other !== other;
		}
		/**
		* Checks if `value` is likely an `arguments` object.
		*
		* @static
		* @memberOf _
		* @since 0.1.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is an `arguments` object,
		*  else `false`.
		* @example
		*
		* _.isArguments(function() { return arguments; }());
		* // => true
		*
		* _.isArguments([1, 2, 3]);
		* // => false
		*/
		var isArguments = baseIsArguments(function() {
			return arguments;
		}()) ? baseIsArguments : function(value) {
			return isObjectLike(value) && hasOwnProperty.call(value, "callee") && !propertyIsEnumerable.call(value, "callee");
		};
		/**
		* Checks if `value` is classified as an `Array` object.
		*
		* @static
		* @memberOf _
		* @since 0.1.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is an array, else `false`.
		* @example
		*
		* _.isArray([1, 2, 3]);
		* // => true
		*
		* _.isArray(document.body.children);
		* // => false
		*
		* _.isArray('abc');
		* // => false
		*
		* _.isArray(_.noop);
		* // => false
		*/
		var isArray = Array.isArray;
		/**
		* Checks if `value` is array-like. A value is considered array-like if it's
		* not a function and has a `value.length` that's an integer greater than or
		* equal to `0` and less than or equal to `Number.MAX_SAFE_INTEGER`.
		*
		* @static
		* @memberOf _
		* @since 4.0.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is array-like, else `false`.
		* @example
		*
		* _.isArrayLike([1, 2, 3]);
		* // => true
		*
		* _.isArrayLike(document.body.children);
		* // => true
		*
		* _.isArrayLike('abc');
		* // => true
		*
		* _.isArrayLike(_.noop);
		* // => false
		*/
		function isArrayLike(value) {
			return value != null && isLength(value.length) && !isFunction(value);
		}
		/**
		* This method is like `_.isArrayLike` except that it also checks if `value`
		* is an object.
		*
		* @static
		* @memberOf _
		* @since 4.0.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is an array-like object,
		*  else `false`.
		* @example
		*
		* _.isArrayLikeObject([1, 2, 3]);
		* // => true
		*
		* _.isArrayLikeObject(document.body.children);
		* // => true
		*
		* _.isArrayLikeObject('abc');
		* // => false
		*
		* _.isArrayLikeObject(_.noop);
		* // => false
		*/
		function isArrayLikeObject(value) {
			return isObjectLike(value) && isArrayLike(value);
		}
		/**
		* Checks if `value` is a buffer.
		*
		* @static
		* @memberOf _
		* @since 4.3.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is a buffer, else `false`.
		* @example
		*
		* _.isBuffer(new Buffer(2));
		* // => true
		*
		* _.isBuffer(new Uint8Array(2));
		* // => false
		*/
		var isBuffer = nativeIsBuffer || stubFalse;
		/**
		* Checks if `value` is classified as a `Function` object.
		*
		* @static
		* @memberOf _
		* @since 0.1.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is a function, else `false`.
		* @example
		*
		* _.isFunction(_);
		* // => true
		*
		* _.isFunction(/abc/);
		* // => false
		*/
		function isFunction(value) {
			if (!isObject(value)) return false;
			var tag = baseGetTag(value);
			return tag == funcTag || tag == genTag || tag == asyncTag || tag == proxyTag;
		}
		/**
		* Checks if `value` is a valid array-like length.
		*
		* **Note:** This method is loosely based on
		* [`ToLength`](http://ecma-international.org/ecma-262/7.0/#sec-tolength).
		*
		* @static
		* @memberOf _
		* @since 4.0.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is a valid length, else `false`.
		* @example
		*
		* _.isLength(3);
		* // => true
		*
		* _.isLength(Number.MIN_VALUE);
		* // => false
		*
		* _.isLength(Infinity);
		* // => false
		*
		* _.isLength('3');
		* // => false
		*/
		function isLength(value) {
			return typeof value == "number" && value > -1 && value % 1 == 0 && value <= MAX_SAFE_INTEGER;
		}
		/**
		* Checks if `value` is the
		* [language type](http://www.ecma-international.org/ecma-262/7.0/#sec-ecmascript-language-types)
		* of `Object`. (e.g. arrays, functions, objects, regexes, `new Number(0)`, and `new String('')`)
		*
		* @static
		* @memberOf _
		* @since 0.1.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is an object, else `false`.
		* @example
		*
		* _.isObject({});
		* // => true
		*
		* _.isObject([1, 2, 3]);
		* // => true
		*
		* _.isObject(_.noop);
		* // => true
		*
		* _.isObject(null);
		* // => false
		*/
		function isObject(value) {
			var type = typeof value;
			return value != null && (type == "object" || type == "function");
		}
		/**
		* Checks if `value` is object-like. A value is object-like if it's not `null`
		* and has a `typeof` result of "object".
		*
		* @static
		* @memberOf _
		* @since 4.0.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is object-like, else `false`.
		* @example
		*
		* _.isObjectLike({});
		* // => true
		*
		* _.isObjectLike([1, 2, 3]);
		* // => true
		*
		* _.isObjectLike(_.noop);
		* // => false
		*
		* _.isObjectLike(null);
		* // => false
		*/
		function isObjectLike(value) {
			return value != null && typeof value == "object";
		}
		/**
		* Checks if `value` is a plain object, that is, an object created by the
		* `Object` constructor or one with a `[[Prototype]]` of `null`.
		*
		* @static
		* @memberOf _
		* @since 0.8.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is a plain object, else `false`.
		* @example
		*
		* function Foo() {
		*   this.a = 1;
		* }
		*
		* _.isPlainObject(new Foo);
		* // => false
		*
		* _.isPlainObject([1, 2, 3]);
		* // => false
		*
		* _.isPlainObject({ 'x': 0, 'y': 0 });
		* // => true
		*
		* _.isPlainObject(Object.create(null));
		* // => true
		*/
		function isPlainObject(value) {
			if (!isObjectLike(value) || baseGetTag(value) != objectTag) return false;
			var proto = getPrototype(value);
			if (proto === null) return true;
			var Ctor = hasOwnProperty.call(proto, "constructor") && proto.constructor;
			return typeof Ctor == "function" && Ctor instanceof Ctor && funcToString.call(Ctor) == objectCtorString;
		}
		/**
		* Checks if `value` is classified as a typed array.
		*
		* @static
		* @memberOf _
		* @since 3.0.0
		* @category Lang
		* @param {*} value The value to check.
		* @returns {boolean} Returns `true` if `value` is a typed array, else `false`.
		* @example
		*
		* _.isTypedArray(new Uint8Array);
		* // => true
		*
		* _.isTypedArray([]);
		* // => false
		*/
		var isTypedArray = nodeIsTypedArray ? baseUnary(nodeIsTypedArray) : baseIsTypedArray;
		/**
		* Converts `value` to a plain object flattening inherited enumerable string
		* keyed properties of `value` to own properties of the plain object.
		*
		* @static
		* @memberOf _
		* @since 3.0.0
		* @category Lang
		* @param {*} value The value to convert.
		* @returns {Object} Returns the converted plain object.
		* @example
		*
		* function Foo() {
		*   this.b = 2;
		* }
		*
		* Foo.prototype.c = 3;
		*
		* _.assign({ 'a': 1 }, new Foo);
		* // => { 'a': 1, 'b': 2 }
		*
		* _.assign({ 'a': 1 }, _.toPlainObject(new Foo));
		* // => { 'a': 1, 'b': 2, 'c': 3 }
		*/
		function toPlainObject(value) {
			return copyObject(value, keysIn(value));
		}
		/**
		* Creates an array of the own and inherited enumerable property names of `object`.
		*
		* **Note:** Non-object values are coerced to objects.
		*
		* @static
		* @memberOf _
		* @since 3.0.0
		* @category Object
		* @param {Object} object The object to query.
		* @returns {Array} Returns the array of property names.
		* @example
		*
		* function Foo() {
		*   this.a = 1;
		*   this.b = 2;
		* }
		*
		* Foo.prototype.c = 3;
		*
		* _.keysIn(new Foo);
		* // => ['a', 'b', 'c'] (iteration order is not guaranteed)
		*/
		function keysIn(object) {
			return isArrayLike(object) ? arrayLikeKeys(object, true) : baseKeysIn(object);
		}
		/**
		* This method is like `_.assign` except that it recursively merges own and
		* inherited enumerable string keyed properties of source objects into the
		* destination object. Source properties that resolve to `undefined` are
		* skipped if a destination value exists. Array and plain object properties
		* are merged recursively. Other objects and value types are overridden by
		* assignment. Source objects are applied from left to right. Subsequent
		* sources overwrite property assignments of previous sources.
		*
		* **Note:** This method mutates `object`.
		*
		* @static
		* @memberOf _
		* @since 0.5.0
		* @category Object
		* @param {Object} object The destination object.
		* @param {...Object} [sources] The source objects.
		* @returns {Object} Returns `object`.
		* @example
		*
		* var object = {
		*   'a': [{ 'b': 2 }, { 'd': 4 }]
		* };
		*
		* var other = {
		*   'a': [{ 'c': 3 }, { 'e': 5 }]
		* };
		*
		* _.merge(object, other);
		* // => { 'a': [{ 'b': 2, 'c': 3 }, { 'd': 4, 'e': 5 }] }
		*/
		var merge = createAssigner(function(object, source, srcIndex) {
			baseMerge(object, source, srcIndex);
		});
		/**
		* Creates a function that returns `value`.
		*
		* @static
		* @memberOf _
		* @since 2.4.0
		* @category Util
		* @param {*} value The value to return from the new function.
		* @returns {Function} Returns the new constant function.
		* @example
		*
		* var objects = _.times(2, _.constant({ 'a': 1 }));
		*
		* console.log(objects);
		* // => [{ 'a': 1 }, { 'a': 1 }]
		*
		* console.log(objects[0] === objects[1]);
		* // => true
		*/
		function constant(value) {
			return function() {
				return value;
			};
		}
		/**
		* This method returns the first argument it receives.
		*
		* @static
		* @since 0.1.0
		* @memberOf _
		* @category Util
		* @param {*} value Any value.
		* @returns {*} Returns `value`.
		* @example
		*
		* var object = { 'a': 1 };
		*
		* console.log(_.identity(object) === object);
		* // => true
		*/
		function identity(value) {
			return value;
		}
		/**
		* This method returns `false`.
		*
		* @static
		* @memberOf _
		* @since 4.13.0
		* @category Util
		* @returns {boolean} Returns `false`.
		* @example
		*
		* _.times(2, _.stubFalse);
		* // => [false, false]
		*/
		function stubFalse() {
			return false;
		}
		module.exports = merge;
	})))(), 1);
	function createDefaultGeneratorOptions(opts) {
		return (0, import_lodash_merge.default)({
			disableWarnings: false,
			disableErrors: false,
			outputIndentSize: 4,
			enableBlockQuoteAttributionDash: true,
			substitutionDateFormat: "y-MM-dd",
			htmlClass: {
				lineBlock: "line-block",
				lineBlockLine: "line",
				definitionListItemClassifier: "classifier",
				fieldList: "docinfo",
				optionList: "option-list",
				optionListItemOption: "option",
				citationRef: "citation-reference",
				citationDef: "citation-definition",
				citationDefGroup: "citations",
				citationDefBacklinks: "backlinks",
				footnoteRef: "footnote-reference",
				footnoteDef: "footnote-definition",
				footnoteDefGroup: "footnotes",
				footnoteDefBacklinks: "backlinks",
				inlineInternalTarget: "target",
				literalBlock: "literal-block",
				literalInline: "literal",
				codeBlock: "code",
				codeInline: "code",
				docTestBlock: "doctest",
				directiveAdmonition: "admonition",
				directiveCentered: "centered",
				directiveContainer: "container",
				mathBlock: "formula",
				mathInline: "formula",
				tocTree: "toc-tree"
			},
			defaultLiteralBlockLanguage: "txt",
			defaultCodeDirectiveLanguage: "txt",
			directivesWillOutputMdContainers: []
		}, opts);
	}
	//#endregion
	//#region src/Parser/RstParserOptions.ts
	function createDefaultParserOptions(opts) {
		return (0, import_lodash_merge.default)({
			disableWarnings: false,
			disableErrors: false,
			parseFirstFieldListAsDocumentMeta: true,
			inputIndentSize: opts?.inputIndentSize ?? 4,
			defaultInterpretedTextRole: opts?.defaultInterpretedTextRole ?? "title-reference",
			enableCharacterLevelInlineMarkup: opts?.enableCharacterLevelInlineMarkup ?? false,
			directivesWithRawText: [],
			directivesWithInitContent: [],
			directivesWithInvisibleContent: [],
			epilog: ""
		}, opts);
	}
	//#endregion
	//#region src/Plugins/Only/parsePythonBinaryExpr.ts
	function findEndOfWord(input, position) {
		if (position >= input.length) return input.length;
		const wordSeparatorRe = /[\s()]/;
		if (wordSeparatorRe.test(input.charAt(position))) return position;
		while (position < input.length && !wordSeparatorRe.test(input.charAt(position))) position++;
		return position;
	}
	function tokenizePythonBinaryExpr(input) {
		const tokens = new Array();
		let idx = 0;
		while (idx < input.length) {
			const c = input.charAt(idx);
			if (/\s/.test(c)) {
				idx += 1;
				continue;
			}
			const endOfWordIdx = findEndOfWord(input, idx);
			const currentWord = input.substring(idx, endOfWordIdx);
			switch (true) {
				case c === "(":
					tokens.push({ type: "L_PAREN" });
					idx += 1;
					break;
				case c === ")":
					tokens.push({ type: "R_PAREN" });
					idx += 1;
					break;
				case currentWord === "not":
					tokens.push({ type: "NOT" });
					idx += currentWord.length;
					break;
				case currentWord === "and":
					tokens.push({ type: "AND" });
					idx += currentWord.length;
					break;
				case currentWord === "or":
					tokens.push({ type: "OR" });
					idx += currentWord.length;
					break;
				default:
					tokens.push({
						type: "TERMINAL",
						value: currentWord
					});
					idx += currentWord.length;
			}
		}
		return tokens;
	}
	function parsePythonBinaryExpr(input) {
		const tokens = tokenizePythonBinaryExpr(input);
		let tokenIdx = 0;
		const peek = (offset = 0) => {
			const idx = tokenIdx + offset;
			if (idx < 0 || idx >= tokens.length) return null;
			return tokens[idx];
		};
		const consume = (expectedTokenType) => {
			if (tokenIdx < 0 || tokenIdx >= tokens.length) throw new Error("Out of tokens");
			const token = tokens[tokenIdx];
			if (expectedTokenType !== void 0 && token.type !== expectedTokenType) throw new Error(`Unexpected token expected:${expectedTokenType} actual:${token.type}`);
			tokenIdx += 1;
			return token;
		};
		const parseExpr = () => {
			switch (true) {
				case peek()?.type === "L_PAREN": {
					consume("L_PAREN");
					const expr = parseExpr();
					consume("R_PAREN");
					return expr;
				}
				case peek()?.type === "NOT":
					consume("NOT");
					return {
						operator: "NOT",
						left: parseExpr()
					};
				case peek(1)?.type === "AND": {
					const left = consume("TERMINAL");
					if (!left.value) throw new Error("Missing terminal");
					consume("AND");
					const right = parseExpr();
					return {
						operator: "AND",
						left: { terminal: left.value },
						right
					};
				}
				case peek(1)?.type === "OR": {
					const left = consume("TERMINAL");
					if (!left.value) throw new Error("Missing terminal");
					consume("OR");
					const right = parseExpr();
					return {
						operator: "OR",
						left: { terminal: left.value },
						right
					};
				}
				case peek()?.type === "TERMINAL": {
					const terminal = consume("TERMINAL").value;
					if (!terminal) throw new Error("Missing terminal");
					return { terminal };
				}
				default: throw new Error(`Unexpected token:${peek()?.type}`);
			}
		};
		const expr = parseExpr();
		if (tokenIdx !== tokens.length) throw new Error(`Failed to parseExpr tokenIdx:${tokenIdx} tokens:${tokens.length}`);
		return expr;
	}
	function evaluatePythonExpr(input, env) {
		const evalExpr = (expr) => {
			if (!expr) throw new Error("Missing expr");
			switch (true) {
				case expr.terminal !== void 0: return Boolean(env?.[expr.terminal]);
				case expr.operator === "NOT": return !evalExpr(expr.left);
				case expr.operator === "AND": return evalExpr(expr.left) && evalExpr(expr.right);
				case expr.operator === "OR": return evalExpr(expr.left) || evalExpr(expr.right);
			}
			throw new Error("Failed to evalExpr");
		};
		return evalExpr(parsePythonBinaryExpr(input));
	}
	//#endregion
	//#region src/Plugins/Only/OnlyPlugin.ts
	var ONLY_DIRECTIVE = "only";
	var onlyDirectivePlugin = {
		onBeforeParse: (parserOption) => {
			parserOption.directivesWithInitContent.push(ONLY_DIRECTIVE);
		},
		onInstall: (compiler) => {
			compiler.useDirectiveGenerator({
				directives: [ONLY_DIRECTIVE],
				generate: (generatorState, node) => {
					const exprStr = node.initContentText;
					if (!exprStr) throw new RstGeneratorError(generatorState, node, "Missing exprStr");
					try {
						if (!evaluatePythonExpr(exprStr, generatorState.opts.outputEnv)) return;
					} catch (err) {
						if (err instanceof Error) throw new RstGeneratorError(generatorState, node, err.message);
						else throw err;
					}
					generatorState.visitNodes(node.children);
				}
			});
		}
	};
	//#endregion
	//#region src/Generator/RstGenerator.ts
	function createNodeGenerators(nodeType, generateHtml, generateMd) {
		const htmlGenerator = {
			nodeType,
			generate: (generatorState, node, ...args) => {
				generateHtml(generatorState, node, ...args);
			}
		};
		return {
			nodeType,
			htmlGenerator,
			mdGenerator: {
				nodeType,
				generate: (generatorState, node, ...args) => {
					if (generatorState.isUsingForcedHtmlMode) {
						htmlGenerator.generate(generatorState, node, ...args);
						return;
					}
					if (!generateMd) {
						generatorState.useForcedHtmlMode(() => {
							generateHtml(generatorState, node, ...args);
						});
						return;
					}
					generateMd(generatorState, node, ...args);
				}
			}
		};
	}
	function createInterpretedTextGenerators(roles, generateHtml, generateMd) {
		return {
			roles,
			htmlGenerator: {
				roles,
				generate: (generatorState, node) => {
					generateHtml(generatorState, node);
				}
			},
			mdGenerator: {
				roles,
				generate: (generatorState, node) => {
					if (generatorState.isUsingForcedHtmlMode) {
						generateHtml(generatorState, node);
						return;
					}
					if (!generateMd) {
						generatorState.useForcedHtmlMode(() => {
							generateHtml(generatorState, node);
						});
						return;
					}
					generateMd(generatorState, node);
				}
			}
		};
	}
	function createDirectiveGenerators(directives, generateHtml, generateMd) {
		return {
			directives,
			htmlGenerator: {
				directives,
				generate: (generatorState, node) => {
					generateHtml(generatorState, node);
				}
			},
			mdGenerator: {
				directives,
				generate: (generatorState, node) => {
					if (generatorState.isUsingForcedHtmlMode) {
						generateHtml(generatorState, node);
						return;
					}
					if (!generateMd) {
						generatorState.useForcedHtmlMode(() => {
							generateHtml(generatorState, node);
						});
						return;
					}
					generateMd(generatorState, node);
				}
			}
		};
	}
	//#endregion
	//#region src/RstCompilerPlugin.ts
	function createRstCompilerPlugins(opts) {
		return {
			htmlPlugin: {
				onInstall(compiler) {
					for (const generators of opts.directiveGenerators ?? []) compiler.useDirectiveGenerator(generators.htmlGenerator);
					for (const generators of opts.interpretedTextGenerators ?? []) compiler.useInterpretedTextGenerator(generators.htmlGenerator);
				},
				...opts
			},
			mdPlugin: {
				onInstall(compiler) {
					for (const generators of opts.directiveGenerators ?? []) compiler.useDirectiveGenerator(generators.mdGenerator);
					for (const generators of opts.interpretedTextGenerators ?? []) compiler.useInterpretedTextGenerator(generators.mdGenerator);
				},
				...opts
			}
		};
	}
	//#endregion
	//#region src/Plugins/Container/ContainerPlugin.ts
	var CONTAINER_DIRECTIVE = "container";
	var containerDirectivePlugins = createRstCompilerPlugins({
		directiveGenerators: [createDirectiveGenerators([CONTAINER_DIRECTIVE], (generatorState, node) => {
			const attrs = new HtmlAttributeStore();
			attrs.append("class", generatorState.opts.htmlClass.directiveContainer);
			attrs.append("class", normalizeSimpleName(node.initContentText));
			generatorState.writeLineHtmlTagWithAttr("div", node, attrs, () => {
				generatorState.visitNodes(node.children);
			});
		}, (generatorState, node) => {
			generatorState.visitNodes(node.children);
		})],
		onBeforeParse: (parserOption) => {
			parserOption.directivesWithInitContent.push(CONTAINER_DIRECTIVE);
		}
	});
	//#endregion
	//#region src/Plugins/Admonition/AdmonitionPlugin.ts
	var RST_ADMONITION_DIRECTIVES = [
		"info",
		"attention",
		"caution",
		"danger",
		"error",
		"hint",
		"important",
		"seealso",
		"note",
		"tip",
		"warning"
	];
	var specificAdmonitionDirectiveGenerators = createDirectiveGenerators(RST_ADMONITION_DIRECTIVES, (generatorState, node) => {
		const attrs = new HtmlAttributeStore();
		attrs.append("class", generatorState.opts.htmlClass.directiveAdmonition);
		attrs.append("class", node.directive);
		generatorState.writeLineHtmlTagWithAttr("div", node, attrs, () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		const containerType = (() => {
			switch (node.directive) {
				case "info":
				case "note":
				case "hint":
				case "important":
				case "seealso": return "info";
				case "tip": return "tip";
				case "warning": return "warning";
				case "attention":
				case "caution":
				case "danger":
				case "error": return "danger";
				default: return "info";
			}
		})();
		generatorState.writeLineMdContainer(containerType, node, () => {
			generatorState.visitNodes(node.children);
		});
	});
	var GENERIC_ADMONITION_DIRECTIVE = "admonition";
	var admonitionDirectivePlugins = createRstCompilerPlugins({
		directiveGenerators: [specificAdmonitionDirectiveGenerators, createDirectiveGenerators([GENERIC_ADMONITION_DIRECTIVE], (generatorState, node) => {
			const attrs = new HtmlAttributeStore();
			attrs.append("class", generatorState.opts.htmlClass.directiveAdmonition);
			attrs.append("class", node.directive);
			attrs.append("class", normalizeSimpleName(node.initContentText));
			generatorState.writeLineHtmlTagWithAttr("div", node, attrs, () => {
				generatorState.visitNodes(node.initContent);
				generatorState.visitNodes(node.children);
			});
		}, (generatorState, node) => {
			const admonition = normalizeSimpleName(node.initContentText);
			generatorState.writeLineMdContainer(admonition, node, () => {
				generatorState.visitNodes(node.children);
			});
		})],
		onBeforeParse: (parserOption) => {
			parserOption.directivesWithInitContent.push(GENERIC_ADMONITION_DIRECTIVE);
		},
		onBeforeGenerate: (generatorOptions) => {
			generatorOptions.directivesWillOutputMdContainers.push(GENERIC_ADMONITION_DIRECTIVE);
			generatorOptions.directivesWillOutputMdContainers.push(...RST_ADMONITION_DIRECTIVES);
		}
	});
	//#endregion
	//#region src/Plugins/Math/MathPlugin.ts
	var globalHeaderKey = "katex";
	var globalHeader = "<link rel=\"stylesheet\" href=\"https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.css\" integrity=\"sha384-zh0CIslj+VczCZtlzBcjt5ppRcsAmDnRem7ESsYwWwg3m/OaJ2l4x7YBZl9Kxxib\" crossorigin=\"anonymous\">";
	var MATH_DIRECTIVE = "math";
	var mathDirectiveGenerators = createDirectiveGenerators([MATH_DIRECTIVE], (generatorState, node) => {
		generatorState.writeLineHtmlTagWithAttr("div", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.mathBlock }), () => {
			const renderedMath = katex.default.renderToString(node.rawBodyText, generatorState.opts.katex?.opts);
			generatorState.writeLine(renderedMath);
			generatorState.registerGlobalHeader(globalHeaderKey, globalHeader);
		});
	}, (generatorState, node) => {
		generatorState.writeLine("$$");
		generatorState.writeLine(node.rawBodyText);
		generatorState.writeLine("$$");
	});
	var mathInterpretedTextGenerators = createInterpretedTextGenerators(["math"], (generatorState, node) => {
		const renderedMath = katex.default.renderToString(node.rawTextContent);
		generatorState.writeTextWithLinePrefix(`<span class="${generatorState.opts.htmlClass.mathInline}">${renderedMath}</span>`);
		generatorState.registerGlobalHeader(globalHeaderKey, globalHeader);
	}, (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(`$${node.rawTextContent}$`);
	});
	var mathPlugins = createRstCompilerPlugins({
		directiveGenerators: [mathDirectiveGenerators],
		interpretedTextGenerators: [mathInterpretedTextGenerators],
		onBeforeParse: (parserOption) => {
			parserOption.directivesWithRawText.push(MATH_DIRECTIVE);
		}
	});
	//#endregion
	//#region src/utils/sanitizeHtml.ts
	function sanitizeHtml(input) {
		if (/&(amp|lt|gt|quot|apos);/.test(input)) throw new Error("Double sanitize");
		return input.replaceAll(/&(?![a-z]+;)/g, "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;").replaceAll("'", "&apos;");
	}
	//#endregion
	//#region src/Plugins/Code/renderCodeBlockHtml.ts
	function renderCodeBlockHtml(generatorState, language, rawCode, node) {
		generatorState.writeLineHtmlTagWithAttrInSameLine("pre", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.codeBlock }), () => {
			if (!generatorState.opts.shiki) {
				generatorState.writeText(sanitizeHtml(rawCode));
				return;
			}
			let renderedCode;
			if (typeof generatorState.opts.shiki.theme === "string") renderedCode = generatorState.opts.shiki.highlighter.codeToHtml(rawCode, {
				lang: language,
				theme: generatorState.opts.shiki.theme,
				transformers: generatorState.opts.shiki.transformers
			});
			else renderedCode = generatorState.opts.shiki.highlighter.codeToHtml(rawCode, {
				lang: language,
				themes: generatorState.opts.shiki.theme,
				transformers: generatorState.opts.shiki.transformers
			});
			generatorState.writeText(renderedCode);
		});
	}
	//#endregion
	//#region src/Plugins/Code/renderCodeBlockMd.ts
	function renderCodeBlockMd(generatorState, language, rawCode) {
		generatorState.writeLine("```" + language);
		generatorState.writeLine(rawCode);
		generatorState.writeLine("```");
	}
	//#endregion
	//#region src/Plugins/Code/CodePlugin.ts
	var highlightDirectiveGenerators = createDirectiveGenerators(["highlight"], (generatorState, node) => {
		generatorState.opts.defaultLiteralBlockLanguage = node.initContentText;
		generatorState.opts.defaultCodeDirectiveLanguage = node.initContentText;
		generatorState.writeLineHtmlComment(node.toShortString());
	}, (generatorState, node) => {
		generatorState.opts.defaultLiteralBlockLanguage = node.initContentText;
		generatorState.opts.defaultCodeDirectiveLanguage = node.initContentText;
		generatorState.writeLineMdComment(node.toShortString());
	});
	var codeDirectiveGenerators = createDirectiveGenerators(["code", "code-block"], (generatorState, node) => {
		renderCodeBlockHtml(generatorState, getCodeLanguage(node) ?? generatorState.opts.defaultCodeDirectiveLanguage, node.rawBodyText, node);
	}, (generatorState, node) => {
		renderCodeBlockMd(generatorState, getCodeLanguage(node) ?? generatorState.opts.defaultCodeDirectiveLanguage, node.rawBodyText);
	});
	var codeInterpretedTextGenerators = createInterpretedTextGenerators(["code", "mimetype"], (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(`<code>${sanitizeHtml(node.textContent)}</code>`);
	}, (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(`\`${node.textContent}\``);
	});
	var codePlugins = createRstCompilerPlugins({
		directiveGenerators: [highlightDirectiveGenerators, codeDirectiveGenerators],
		interpretedTextGenerators: [codeInterpretedTextGenerators],
		onBeforeParse: (parserOption) => {
			for (const directive of highlightDirectiveGenerators.directives) parserOption.directivesWithInitContent.push(directive);
			for (const directive of codeDirectiveGenerators.directives) {
				parserOption.directivesWithRawText.push(directive);
				parserOption.directivesWithInitContent.push(directive);
			}
		}
	});
	function getCodeLanguage(node) {
		const language = node.initContentText;
		if (!language) return null;
		if (!/^[a-z+]+$/.test(language)) return null;
		return language;
	}
	//#endregion
	//#region src/utils/assertNode.ts
	function assertNode(generatorState, node, expectedNodeType, expectedNumChildren) {
		if (!node) throw new RstGeneratorError(generatorState, "Is not a node");
		if (node.nodeType !== expectedNodeType) throw new RstGeneratorError(generatorState, node, `Is not ${expectedNodeType}`);
		if (expectedNumChildren !== void 0 && node.children.length !== expectedNumChildren) throw new RstGeneratorError(generatorState, node, `Does not have exactly ${expectedNumChildren} child`);
	}
	//#endregion
	//#region src/Plugins/Domains/Js/JsPropGroup.ts
	function getJsPropGroups(generatorState, fieldList) {
		const jsProps = /* @__PURE__ */ new Map();
		for (const fieldListItem of fieldList.children) {
			assertNode(generatorState, fieldListItem, "FieldListItem");
			const fieldName = fieldListItem.name.map((textNode) => textNode.textContent).join(" ");
			const fieldNameParts = fieldName.split(" ");
			const propType = fieldNameParts[0];
			if (!jsProps.has(propType)) jsProps.set(propType, []);
			switch (fieldNameParts.length) {
				case 1:
					jsProps.get(propType)?.push({ node: fieldListItem });
					break;
				case 2:
					if (propType === "param") jsProps.get(propType)?.push({
						node: fieldListItem,
						propName: fieldNameParts[1]
					});
					else jsProps.get(propType)?.push({
						node: fieldListItem,
						propDataType: fieldNameParts[1]
					});
					break;
				case 3:
					jsProps.get(propType)?.push({
						node: fieldListItem,
						propDataType: fieldNameParts[1],
						propName: fieldNameParts[2]
					});
					break;
				default: throw new RstGeneratorError(generatorState, fieldListItem, `Unhandled fieldName:"${fieldName}"`);
			}
		}
		return jsProps;
	}
	function getJsPropGroupLabel(groupType) {
		switch (groupType) {
			case "param": return "Arguments";
			case "rtype": return "Return Type";
			default: return groupType[0].toUpperCase() + groupType.substring(1);
		}
	}
	function renderPropGroupAsHtml(generatorState, propGroup) {
		const { node: fieldListItem, propName, propDataType } = propGroup;
		const isSingleLineDesc = fieldListItem.body.length === 1 && fieldListItem.body[0] instanceof RstParagraph;
		const propNameText = (() => {
			if (!propName) return "";
			let output = "";
			output += "<strong>";
			output += sanitizeHtml(propName);
			if (propDataType) {
				const jsRefSimpleName = normalizeSimpleName(`js-${propDataType}`);
				let propDataTypeHtml;
				if (generatorState.canResolveExternalRef(jsRefSimpleName)) {
					const externalRef = generatorState.resolveExternalRef(propGroup.node, jsRefSimpleName);
					propDataTypeHtml = `<a href="${externalRef.externalUrl}">${sanitizeHtml(externalRef.externalLabel ?? propDataType)}</a>`;
				} else propDataTypeHtml = `<code>${sanitizeHtml(propDataType)}</code>`;
				output += ` (${propDataTypeHtml})`;
			}
			output += "</strong>";
			output += " ";
			if (isSingleLineDesc) output += "&mdash;";
			return output;
		})();
		if (isSingleLineDesc) {
			const descText = generatorState.getChildrenText(() => {
				generatorState.visitNodes(fieldListItem.body[0].children);
			});
			generatorState.writeLine(propNameText + " " + descText);
		} else {
			generatorState.writeLineHtmlTag("p", null, () => {
				generatorState.writeText(propNameText);
			});
			generatorState.visitNodes(fieldListItem.body);
		}
	}
	//#endregion
	//#region src/Plugins/Domains/Js/jsDirectiveOptionsGenerator.ts
	var jsDirectiveOptionsGenerator = createNodeGenerators("FieldList", (generatorState, node) => {
		const jsProps = getJsPropGroups(generatorState, node);
		generatorState.writeLineHtmlTag("dl", node, () => {
			for (const [propType, propGroups] of jsProps.entries()) {
				generatorState.writeLineHtmlTag("dt", null, () => {
					const groupLabel = getJsPropGroupLabel(propType);
					generatorState.writeLine(groupLabel);
				});
				generatorState.writeLineHtmlTag("dd", null, () => {
					if (propGroups.length === 1) renderPropGroupAsHtml(generatorState, propGroups[0]);
					else generatorState.writeLineHtmlTag("ul", null, () => {
						for (const propGroup of propGroups) generatorState.writeLineHtmlTag("li", node, () => {
							renderPropGroupAsHtml(generatorState, propGroup);
						});
					});
				});
			}
		});
	});
	//#endregion
	//#region src/Plugins/Domains/Js/getJsLocalName.ts
	/**
	* Given a full JS signature, this function returns the local scoped name
	*
	* For `$.getJSON(href, callback[, errback])`, this function returns `getJSON`
	*/
	function getJsLocalName(fullName) {
		return /(?<jsName>[a-zA-Z][\w.]+)\(?/.exec(fullName)?.groups?.jsName ?? null;
	}
	//#endregion
	//#region src/Plugins/Domains/Js/getParentModules.ts
	function getParentModules(node) {
		const nameChain = new Array();
		let parent = node;
		while (true) {
			parent = parent.parent;
			if (!parent) break;
			if (!(parent instanceof RstDirective)) continue;
			if (parent.directive !== "js:class" && parent.directive !== "js:module") continue;
			const localName = getJsLocalName(parent.initContentText);
			if (!localName) continue;
			nameChain.unshift(localName);
		}
		return nameChain;
	}
	//#endregion
	//#region src/Plugins/Domains/Js/jsDirectiveGenerators.ts
	var jsDirectives = new Set([
		"js:module",
		"js:function",
		"js:method",
		"js:class",
		"js:data",
		"js:attribute"
	]);
	var jsDirectiveGenerators = createDirectiveGenerators([...jsDirectives], (generatorState, node) => {
		const directive = /js:(?<directive>\w+)/.exec(node.directive)?.groups?.directive;
		if (!directive) throw new RstGeneratorError(generatorState, node, "Failed to get directive");
		const attrs = new HtmlAttributeStore();
		attrs.append("class", "js");
		attrs.append("class", directive);
		generatorState.writeLineHtmlTagWithAttr("dl", node, attrs, () => {
			generatorState.writeLineHtmlTag("dt", null, () => {
				const nameChain = [...getParentModules(node), node.initContentText];
				const url = generatorState.resolveNodeToUrl(node);
				generatorState.writeLine(`<code>${sanitizeHtml(nameChain.join("."))}</code>`);
				generatorState.writeLine(`<a href="${url}">&para;</a>`);
			});
			generatorState.writeLineHtmlTag("dd", null, () => {
				generatorState.useNodeGenerator(jsDirectiveOptionsGenerator.htmlGenerator, () => {
					generatorState.visitNode(node.config);
					generatorState.visitNodes(node.children);
				});
			});
		});
	});
	var jsInterpretedTextGenerators = createInterpretedTextGenerators([...new Set([
		"js:mod",
		"js:func",
		"js:meth",
		"js:class",
		"js:data",
		"js:attr"
	])], (generatorState, node) => {
		const { label, target } = parseEmbededRef(node.rawTextContent);
		const simpleName = normalizeSimpleName(`js-${target}`);
		const externalRef = generatorState.resolveExternalRef(node, simpleName);
		generatorState.writeTextWithLinePrefix(`<a href="${externalRef.externalUrl}">${sanitizeHtml(externalRef.externalLabel ?? label)}</a>`);
	}, (generatorState, node) => {
		const { label, target } = parseEmbededRef(node.rawTextContent);
		const simpleName = normalizeSimpleName(`js-${target}`);
		const externalRef = generatorState.resolveExternalRef(node, simpleName);
		generatorState.writeTextWithLinePrefix(`[${sanitizeHtml(externalRef.externalLabel ?? label)}](${externalRef.externalUrl})`);
	});
	//#endregion
	//#region src/Plugins/Domains/Js/JsPlugin.ts
	var jsDomainPlugins = createRstCompilerPlugins({
		directiveGenerators: [jsDirectiveGenerators],
		interpretedTextGenerators: [jsInterpretedTextGenerators],
		getSimpleName: getJsDirectiveSimpleName,
		onBeforeParse: (parserOption) => {
			for (const directive of jsDirectives) parserOption.directivesWithInitContent.push(directive);
		},
		onParse: (parserOutput) => {
			const jsDomainDirectives = parserOutput.root.findAllChildren("Directive").filter((node) => jsDirectives.has(node.directive));
			for (const directiveNode of jsDomainDirectives) {
				const simpleName = getJsDirectiveSimpleName(directiveNode);
				if (!simpleName) continue;
				parserOutput.simpleNameResolver.registerExplicitNode(directiveNode, simpleName);
				parserOutput.simpleNameResolver.registerNodeAsLinkable(directiveNode, simpleName, true);
			}
		}
	});
	function getJsDirectiveSimpleName(node) {
		if (!(node instanceof RstDirective)) return null;
		if (!jsDirectives.has(node.directive)) return null;
		const localName = getJsLocalName(node.initContentText);
		return normalizeSimpleName(`js-${[...getParentModules(node), localName].join(".")}`);
	}
	//#endregion
	//#region src/Plugins/Tabs/Tabs.browser.js?raw
	var Tabs_browser_default = "// ----------------------------------------------------------------------------\n// MARK: Helpers\n// ----------------------------------------------------------------------------\n\n/**\n * @param {string} groupKey\n * @returns string | null\n */\nconst loadStorage = (groupKey) => {\n    try {\n        return window.localStorage.getItem(`LOCAL_STORAGE_KEY:${groupKey}`)\n    // eslint-disable-next-line no-unused-vars\n    } catch (_err) {\n        return null\n    }\n}\n\n/**\n * @param {string} groupKey\n * @param {string} value\n * @returns string | null\n */\nconst saveStorage = (groupKey, value) => {\n    try {\n        window.localStorage.setItem(`LOCAL_STORAGE_KEY:${groupKey}`, value)\n        return value\n    // eslint-disable-next-line no-unused-vars\n    } catch (_err) {\n        return null\n    }\n}\n\n// ----------------------------------------------------------------------------\n// MARK: Container\n// ----------------------------------------------------------------------------\n\nconst template = document.createElement('template')\ntemplate.innerHTML = `\n    <style>\n        :host {\n            display: flex;\n            flex-wrap: wrap;\n        }\n        ::slotted(ELEMENT_HEADING) {\n            cursor: pointer;\n        }\n        ::slotted(ELEMENT_HEADING[selected]) {\n            font-weight: bold;\n        }\n        ::slotted(ELEMENT_PANEL) {\n            flex-basis: 100%;\n        }\n    </style>\n\n    <slot name=\"TEMPLATE_SLOT_NAME_HEADING\"></slot>\n    <slot name=\"TEMPLATE_SLOT_NAME_PANEL\"></slot>\n`\n\nclass TabContainer extends HTMLElement {\n    constructor() {\n        super()\n        this.attachShadow({ mode: 'open' })\n        this.shadowRoot.appendChild(template.content.cloneNode(true))\n\n        const headingSlot = this.shadowRoot.querySelector('slot[name=\"TEMPLATE_SLOT_NAME_HEADING\"]')\n        headingSlot.addEventListener('slotchange', () => {\n            this.#linkPanels()\n        })\n\n        const panelSlot = this.shadowRoot.querySelector('slot[name=\"TEMPLATE_SLOT_NAME_PANEL\"]')\n        panelSlot.addEventListener('slotchange', () => {\n            this.#linkPanels()\n        })\n    }\n\n    connectedCallback() {\n        this.setAttribute('role', 'tablist')\n    }\n\n    get #headings() {\n        return Array.from(this.querySelectorAll(':scope > ELEMENT_HEADING'))\n    }\n\n    get #panels() {\n        return Array.from(this.querySelectorAll(':scope > ELEMENT_PANEL'))\n    }\n\n    #linkPanels() {\n        for (const heading of this.#headings) {\n            const panel = heading.nextElementSibling\n            if (!panel) {\n                continue\n            }\n\n            heading.setAttribute('aria-controls', panel.id)\n            panel.setAttribute('aria-labelledby', heading.id)\n        }\n\n        // Since this function is called by the 'slotchange' event, this function runs before the child is finished attaching to the DOM\n        // Thus we need to wait for next tick in the event loop to before we can access it via 'this.#headings'\n        setTimeout(() => {\n            const groupKey = this.getAttribute('ATTR_TAB_GROUP_NAME')\n            const lastSelected = loadStorage(groupKey)\n\n            const selectedTab = groupKey\n                ? this.#headings.find((heading) => heading.getAttribute('ATTR_HEADING_NAME') === lastSelected)\n                : this.#headings.find((heading) => heading.selected)\n\n            const newTab = selectedTab ?? this.#headings[0]\n            this.selectTab(newTab)\n        }, 0)\n    }\n\n    #resetTabs() {\n        for (const heading of this.#headings) {\n            heading.selected = false\n        }\n        for (const panel of this.#panels) {\n            panel.hidden = true\n        }\n    }\n\n    /**\n     * @param {TabHeading} newHeading\n     * @returns void\n     */\n    selectTab(newHeading) {\n        this.#resetTabs()\n\n        const newPanelId = newHeading.getAttribute('aria-controls')\n        if (!newPanelId) {\n            return\n        }\n\n        const newPanel = this.querySelector(`#${newPanelId}`)\n        if (!newPanel) {\n            return\n        }\n\n        newHeading.selected = true\n        newPanel.hidden = false\n    }\n\n    /**\n     * Iterates all tab containers of current groupKey and selects the heading that matches current heading\n     *\n     * @param {string} selectedHeadingName\n     * @returns void\n     */\n    selectTabForEveryoneElse(selectedHeadingName) {\n        const groupKey = this.getAttribute('ATTR_TAB_GROUP_NAME')\n        if (!groupKey) {\n            return\n        }\n\n        const allTabContainers = document.querySelectorAll(`ELEMENT_CONTAINER[ATTR_TAB_GROUP_NAME=\"${groupKey}\"]`)\n\n        for (const otherContainer of allTabContainers) {\n            if (otherContainer === this) {\n                continue\n            }\n            if (!(otherContainer instanceof TabContainer)) {\n                continue\n            }\n\n            const otherContainerHeading = otherContainer.querySelector(`ELEMENT_HEADING[ATTR_HEADING_NAME=\"${selectedHeadingName}\"]`)\n            otherContainer.selectTab(otherContainerHeading)\n        }\n\n        saveStorage(groupKey, selectedHeadingName)\n    }\n}\n\ncustomElements.define('ELEMENT_CONTAINER', TabContainer)\n\n// ----------------------------------------------------------------------------\n// MARK: Panel\n// ----------------------------------------------------------------------------\n\nclass TabPanel extends HTMLElement {\n    static counter = 1\n\n    connectedCallback() {\n        if (!this.id) {\n            this.id = `ELEMENT_PANEL-${TabPanel.counter++}`\n        }\n\n        this.setAttribute('role', 'tabpanel')\n    }\n}\n\ncustomElements.define('ELEMENT_PANEL', TabPanel)\n\n// ----------------------------------------------------------------------------\n// MARK: Heading\n// ----------------------------------------------------------------------------\n\nclass TabHeading extends HTMLElement {\n    static counter = 1\n\n    connectedCallback() {\n        if (!this.id) {\n            this.id = `ELEMENT_HEADING-${TabHeading.counter++}`\n        }\n\n        this.setAttribute('role', 'tab')\n        this.setAttribute('aria-selected', 'false')\n        this.setAttribute('tabindex', -1)\n\n        this.addEventListener('click', () => {\n            const container = this.parentNode\n            if (!(container instanceof TabContainer)) {\n                throw new Error('parentNode is not TabContainer')\n            }\n\n            container.selectTab(this)\n            container.selectTabForEveryoneElse(this.getAttribute('ATTR_HEADING_NAME'))\n        })\n    }\n\n    get selected() {\n        return this.hasAttribute('selected')\n    }\n\n    set selected(value) {\n        if (value) {\n            this.setAttribute('selected', '')\n        } else {\n            this.removeAttribute('selected')\n        }\n    }\n\n    static get observedAttributes() {\n        return ['selected']\n    }\n\n    attributeChangedCallback() {\n        const selected = this.hasAttribute('selected')\n        this.setAttribute('aria-selected', selected)\n        this.setAttribute('tabindex', selected ? 0 : -1)\n    }\n}\n\ncustomElements.define('ELEMENT_HEADING', TabHeading)\n";
	//#endregion
	//#region src/Plugins/Tabs/TabsPlugin.ts
	var TAB_CONTAINER_DIRECTIVE = "tabs";
	var TAB_PANEL_GROUP_DIRECTIVE = "group-tab";
	var TAB_PANEL_CODEGROUP_DIRECTIVE = "code-tab";
	var GENERATOR_GLOBAL_HEADER_KEY = "tabs-plugin";
	var TabsClientConstant = Object.freeze({
		ELEMENT_CONTAINER: "rst-tabs-container",
		ELEMENT_HEADING: "rst-tab-heading",
		ELEMENT_PANEL: "rst-tab-panel",
		TEMPLATE_SLOT_NAME_HEADING: "heading",
		TEMPLATE_SLOT_NAME_PANEL: "panel",
		ATTR_TAB_GROUP_NAME: "data-group-name",
		ATTR_HEADING_NAME: "data-heading",
		LOCAL_STORAGE_KEY: "rst-compiler:tabs-plugin"
	});
	var tabContainerDirectiveGenerators = createDirectiveGenerators([TAB_CONTAINER_DIRECTIVE], (generatorState, node) => {
		const attrs = new HtmlAttributeStore();
		attrs.append(TabsClientConstant.ATTR_TAB_GROUP_NAME, getTabsGroupKey(generatorState, node));
		generatorState.registerGlobalHeader(GENERATOR_GLOBAL_HEADER_KEY, getTabsClientScript());
		generatorState.writeLineHtmlTagWithAttr(TabsClientConstant.ELEMENT_CONTAINER, node, attrs, () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		const groupKey = getTabsGroupKey(generatorState, node);
		const containerLabel = groupKey ? `tabs key:${groupKey}` : "tabs";
		generatorState.writeLineMdContainer(containerLabel, node, () => {
			generatorState.useNoLineBreaksBetweenBlocks(() => {
				generatorState.visitNodes(node.children);
			});
		});
	});
	function getTabsGroupKey(generatorState, node) {
		let childrenDirective = null;
		for (const child of node.children) {
			assertNode(generatorState, child, "Directive");
			if (childrenDirective !== null && childrenDirective !== child.directive) throw new RstGeneratorError(generatorState, child, `Expected "${childrenDirective}" but got "${child.directive}"`);
			childrenDirective = child.directive;
		}
		if (!childrenDirective) throw new RstGeneratorError(generatorState, node, "Failed to get childrenDirective");
		switch (childrenDirective) {
			case "tab": return "";
			case TAB_PANEL_GROUP_DIRECTIVE: return TAB_PANEL_GROUP_DIRECTIVE;
			case TAB_PANEL_CODEGROUP_DIRECTIVE: return TAB_PANEL_CODEGROUP_DIRECTIVE;
			default: throw new RstGeneratorError(generatorState, node, `Unexpected directive:"${childrenDirective}"`);
		}
	}
	var tabsDirectivePlugins = createRstCompilerPlugins({
		directiveGenerators: [
			tabContainerDirectiveGenerators,
			createDirectiveGenerators(["tab", TAB_PANEL_GROUP_DIRECTIVE], (generatorState, node) => {
				const headingAttrs = new HtmlAttributeStore();
				headingAttrs.set("role", "heading");
				headingAttrs.set("slot", TabsClientConstant.TEMPLATE_SLOT_NAME_HEADING);
				headingAttrs.set(TabsClientConstant.ATTR_HEADING_NAME, normalizeSimpleName(node.initContentText));
				const panelAttrs = new HtmlAttributeStore();
				panelAttrs.set("role", "region");
				panelAttrs.set("slot", TabsClientConstant.TEMPLATE_SLOT_NAME_PANEL);
				generatorState.writeLineHtmlTagWithAttr(TabsClientConstant.ELEMENT_HEADING, null, headingAttrs, () => {
					generatorState.writeLine(node.initContentText);
				});
				generatorState.writeLineHtmlTagWithAttr(TabsClientConstant.ELEMENT_PANEL, null, panelAttrs, () => {
					generatorState.visitNodes(node.children);
				});
			}, (generatorState, node) => {
				generatorState.writeLine(`== ${node.initContentText}`);
				generatorState.visitNodes(node.children);
			}),
			createDirectiveGenerators([TAB_PANEL_CODEGROUP_DIRECTIVE], (generatorState, node) => {
				const { label, language } = getCodeTabInfo(node);
				const headingAttrs = new HtmlAttributeStore();
				headingAttrs.set("role", "heading");
				headingAttrs.set("slot", TabsClientConstant.TEMPLATE_SLOT_NAME_HEADING);
				headingAttrs.set(TabsClientConstant.ATTR_HEADING_NAME, normalizeSimpleName(label));
				const panelAttrs = new HtmlAttributeStore();
				panelAttrs.set("role", "region");
				panelAttrs.set("slot", TabsClientConstant.TEMPLATE_SLOT_NAME_PANEL);
				generatorState.writeLineHtmlTagWithAttr(TabsClientConstant.ELEMENT_HEADING, null, headingAttrs, () => {
					generatorState.writeLine(label);
				});
				generatorState.writeLineHtmlTagWithAttr(TabsClientConstant.ELEMENT_PANEL, null, panelAttrs, () => {
					renderCodeBlockHtml(generatorState, language, node.rawBodyText, node);
				});
			}, (generatorState, node) => {
				const { label, language } = getCodeTabInfo(node);
				generatorState.writeLine(`== ${label}`);
				renderCodeBlockMd(generatorState, language, node.rawBodyText);
			})
		],
		onBeforeParse: (parserOption) => {
			parserOption.directivesWithRawText.push(TAB_PANEL_CODEGROUP_DIRECTIVE);
			parserOption.directivesWithInitContent.push("tab");
			parserOption.directivesWithInitContent.push(TAB_PANEL_GROUP_DIRECTIVE);
			parserOption.directivesWithInitContent.push(TAB_PANEL_CODEGROUP_DIRECTIVE);
		},
		onBeforeGenerate: (generatorOptions) => {
			generatorOptions.directivesWillOutputMdContainers.push(TAB_CONTAINER_DIRECTIVE);
		}
	});
	function getCodeTabInfo(node) {
		const origLabel = node.initContentText;
		const idxOfFirstSpace = origLabel.indexOf(" ");
		const languageCandidate = idxOfFirstSpace >= 0 ? origLabel.substring(0, idxOfFirstSpace) : origLabel;
		for (const languageInfo of shiki.bundledLanguagesInfo) if (languageInfo.id === languageCandidate || languageInfo.aliases?.includes(languageCandidate)) return {
			language: languageCandidate,
			label: idxOfFirstSpace >= 0 ? origLabel.substring(idxOfFirstSpace + 1) : languageInfo.name
		};
		return {
			language: "txt",
			label: origLabel
		};
	}
	function getTabsClientScript() {
		let output = `
<script type="text/javascript">
(() => {
${Tabs_browser_default}
})()
<\/script>
    `;
		for (const [origText, replacement] of Object.entries(TabsClientConstant)) output = output.replaceAll(origText, replacement);
		return output;
	}
	//#endregion
	//#region src/Plugins/TocTree/TocTreePlugin.ts
	var TOCTREE_DIRECTIVE = "toctree";
	var tocTreeDirectivePlugins = createRstCompilerPlugins({
		directiveGenerators: [createDirectiveGenerators([TOCTREE_DIRECTIVE], (generatorState, node) => {
			if (node.config?.hasField("hidden")) {
				generatorState.writeLineHtmlComment(node.toShortString());
				return;
			}
			generatorState.writeLineHtmlTagWithAttr("ul", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.tocTree }), () => {
				const lines = node.rawBodyText.split("\n");
				for (const line of lines) {
					if (!line) continue;
					generatorState.writeLineHtmlTag("li", null, () => {
						const { label, target } = parseEmbededRef(line);
						const { externalUrl, externalLabel } = generatorState.resolveExternalDoc(node, target);
						const displayLabel = label === target ? externalLabel ?? label : label;
						generatorState.writeLine(`<a href="${externalUrl}">${displayLabel}</a>`);
					});
				}
			});
		}, (generatorState, node) => {
			if (node.config?.hasField("hidden")) {
				generatorState.writeLineMdComment(node.toShortString());
				return;
			}
			const lines = node.rawBodyText.split("\n");
			for (const line of lines) {
				if (!line) continue;
				generatorState.usePrefix({
					val: "* ",
					replacementAfterOnce: "  "
				}, () => {
					const { label, target } = parseEmbededRef(line);
					const { externalUrl, externalLabel } = generatorState.resolveExternalDoc(node, target);
					const displayLabel = label === target ? externalLabel ?? label : label;
					generatorState.writeLine(`[${displayLabel}](${externalUrl})`);
				});
			}
		})],
		getSimpleName: getTocTreeDirectiveSimpleName,
		onBeforeParse: (parserOption) => {
			parserOption.directivesWithRawText.push(TOCTREE_DIRECTIVE);
		},
		onParse: (parserOutput) => {
			const tocTreeDirectives = parserOutput.root.findAllChildren("Directive").filter((node) => node.directive === TOCTREE_DIRECTIVE);
			for (const tocTreeNode of tocTreeDirectives) {
				if (tocTreeNode.config?.hasField("hidden")) continue;
				const simpleName = getTocTreeDirectiveSimpleName(tocTreeNode);
				if (!simpleName) continue;
				parserOutput.simpleNameResolver.registerExplicitNode(tocTreeNode, simpleName);
				parserOutput.simpleNameResolver.registerNodeAsLinkable(tocTreeNode, simpleName, true);
			}
		}
	});
	function getTocTreeDirectiveSimpleName(node) {
		if (!(node instanceof RstDirective)) return null;
		if (node.directive !== TOCTREE_DIRECTIVE) return null;
		const name = node.config?.getField("name");
		if (!name) return null;
		return normalizeSimpleName(name);
	}
	var centeredDirectivePlugins = createRstCompilerPlugins({ directiveGenerators: [createDirectiveGenerators(["centered"], (generatorState, node) => {
		generatorState.writeLineHtmlTagWithAttr("div", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.directiveCentered }), () => {
			generatorState.visitNodes(node.children);
		});
	})] });
	//#endregion
	//#region src/Plugins/HtmlClass/HtmlClassPlugin.ts
	var htmlClassDirectiveGenerators = createDirectiveGenerators(["class", "rst-class"], (generatorState, node) => {
		generatorState.writeLineHtmlComment(node.toShortString());
		if (node.children.length > 0) {
			generatorState.writeLine();
			generatorState.visitNodes(node.children);
		}
	}, (generatorState, node) => {
		generatorState.writeLineMdComment(node.toShortString());
		if (node.children.length > 0) {
			generatorState.writeLine();
			generatorState.visitNodes(node.children);
		}
	});
	var htmlClassDirectivePlugins = createRstCompilerPlugins({
		directiveGenerators: [htmlClassDirectiveGenerators],
		onBeforeParse: (parserOption) => {
			for (const directive of htmlClassDirectiveGenerators.directives) {
				parserOption.directivesWithInitContent.push(directive);
				parserOption.directivesWithInvisibleContent.push(directive);
			}
		},
		onParse: (parserOutput) => {
			const directiveNodes = parserOutput.root.findAllChildren("Directive");
			for (const directiveNode of directiveNodes) {
				if (!htmlClassDirectiveGenerators.directives.includes(directiveNode.directive)) continue;
				const targetNodes = (() => {
					if (directiveNode.children.length > 0) return directiveNode.children;
					else {
						let targetNode = directiveNode.getNextNodeInTree();
						while (targetNode !== null) {
							if (targetNode.willRenderVisibleContent) break;
							targetNode = targetNode.getNextNodeInTree();
						}
						if (!targetNode) return [];
						return [targetNode];
					}
				})();
				for (const targetNode of targetNodes) parserOutput.htmlAttrResolver.registerNodeWithClass(targetNode, directiveNode);
			}
		}
	});
	//#endregion
	//#region src/Plugins/Image/getImageInfo.ts
	function getImageInfo(generatorState, node) {
		let needHtmlTag = false;
		const attrs = new HtmlAttributeStore();
		attrs.set("src", node.initContentText);
		for (const attrKey of [
			"alt",
			"width",
			"height",
			"loading",
			"class"
		]) {
			const attrValue = node.config?.getField(attrKey);
			if (!attrValue) continue;
			needHtmlTag ||= attrKey !== "alt";
			attrs.set(attrKey, attrValue);
		}
		return {
			attrs,
			targetUrl: (() => {
				const target = node.config?.getField("target");
				if (!target) return null;
				if (urlRe.test(target) || filePathRe.test(target)) return target;
				return generatorState.resolveNodeToUrl(node);
			})(),
			needHtmlTag
		};
	}
	//#endregion
	//#region src/Plugins/Image/createImgTagHtml.ts
	function createImgTagHtml(imgInfo) {
		const { attrs, targetUrl } = imgInfo;
		const imgTag = `<img${attrs.toString()} />`;
		if (imgInfo.targetUrl) return `<a href="${targetUrl}">${imgTag}</a>`;
		else return imgTag;
	}
	//#endregion
	//#region src/Plugins/Image/createImgTagMd.ts
	function createImgTagMd(imgInfo) {
		const { needHtmlTag, attrs, targetUrl } = imgInfo;
		if (needHtmlTag) return createImgTagHtml(imgInfo);
		const imgTag = `![${attrs.get("alt")}](${attrs.get("src")})`;
		if (targetUrl) return `[${imgTag}](${targetUrl})`;
		else return imgTag;
	}
	//#endregion
	//#region src/Plugins/Image/ImagePlugin.ts
	var imageDirectiveGenerators = createDirectiveGenerators(["image", "figure"], (generatorState, node) => {
		const imgTag = createImgTagHtml(getImageInfo(generatorState, node));
		switch (node.directive) {
			case "image":
				generatorState.writeLine(imgTag);
				break;
			case "figure":
				generatorState.writeLineHtmlTag("figure", node, () => {
					generatorState.writeLine(imgTag);
					if (node.children.length > 0) {
						generatorState.writeLine();
						generatorState.visitNodes(node.children);
					}
				});
				break;
			default: throw new RstGeneratorError(generatorState, node, `Unhandled directive:"${node.directive}"`);
		}
	}, (generatorState, node) => {
		const imgTag = createImgTagMd(getImageInfo(generatorState, node));
		generatorState.writeLine(imgTag);
		if (node.children.length > 0) {
			generatorState.writeLine();
			generatorState.visitNodes(node.children);
		}
	});
	var imageDirectivePlugins = createRstCompilerPlugins({
		directiveGenerators: [imageDirectiveGenerators],
		onBeforeParse: (parserOption) => {
			for (const directive of imageDirectiveGenerators.directives) parserOption.directivesWithInitContent.push(directive);
		}
	});
	var metaDirectivePlugins = createRstCompilerPlugins({ directiveGenerators: [createDirectiveGenerators(["meta"], (generatorState, node) => {
		generatorState.writeLineHtmlComment(node.toShortString());
		const metaInfos = getMetaInfo(node);
		if (metaInfos.length === 0) return;
		const headerKey = `meta-${node.id}`;
		let headerText = "";
		for (const metaInfo of metaInfos) {
			headerText += "<meta";
			for (const [attrKey, attrVal] of metaInfo.entries()) headerText += ` ${attrKey}="${attrVal ?? ""}"`;
			headerText += ">\n";
		}
		generatorState.registerGlobalHeader(headerKey, headerText);
	}, (generatorState, node) => {
		generatorState.writeLineMdComment(node.toShortString());
		const metaInfos = getMetaInfo(node);
		if (metaInfos.length === 0) return;
		const headerKey = `meta-${node.id}`;
		let headerText = "";
		headerText += "---\n";
		headerText += "head:\n";
		for (const metaInfo of metaInfos) {
			headerText += "  - - meta\n";
			let isFirst = true;
			for (const [attrKey, attrVal] of metaInfo.entries()) {
				if (isFirst) {
					headerText += `    - ${attrKey}:`;
					isFirst = false;
				} else headerText += `      ${attrKey}:`;
				if (attrVal) headerText += ` ${attrVal}`;
				headerText += "\n";
			}
		}
		headerText += "---\n";
		generatorState.registerGlobalHeader(headerKey, headerText);
	})] });
	function getMetaInfo(directiveNode) {
		const metaInfos = new Array();
		for (const fieldListItem of directiveNode.config?.children ?? []) {
			if (!(fieldListItem instanceof RstFieldListItem)) continue;
			const metaTagAttrs = /* @__PURE__ */ new Map();
			metaInfos.push(metaTagAttrs);
			const nameText = fieldListItem.nameText;
			const metaNameEndIdx = nameText.search(" ");
			if (metaNameEndIdx >= 0) metaTagAttrs.set("name", nameText.substring(0, metaNameEndIdx));
			else if (!nameText.includes("=")) metaTagAttrs.set("name", nameText);
			if (nameText.includes("=")) {
				const attrRe = /(?: |^)(?<key>[\w-]+)(?:=(?<val>[\w-]+))?/g;
				attrRe.lastIndex = metaNameEndIdx;
				while (attrRe.lastIndex < nameText.length) {
					const attrMatch = attrRe.exec(nameText);
					const key = attrMatch?.groups?.key;
					if (!key) break;
					const val = attrMatch?.groups?.val ?? null;
					metaTagAttrs.set(key, val);
				}
			}
			const contentText = fieldListItem.bodyText;
			if (contentText) metaTagAttrs.set("content", contentText);
		}
		return metaInfos;
	}
	//#endregion
	//#region src/utils/parseCsv.ts
	function parseCsv(csvText) {
		if (!csvText) return [];
		const rows = new Array();
		let columns = new Array();
		let columnText = "";
		let isInQuote = false;
		const addRow = () => {
			rows.push(columns);
			columns = [];
		};
		const addColumn = () => {
			columns.push(columnText.trim());
			columnText = "";
		};
		for (let i = 0; i < csvText.length; i++) {
			const curr = csvText[i];
			const next = csvText[i + 1];
			if (curr === "\n" && !isInQuote) {
				addColumn();
				addRow();
				continue;
			}
			if (curr === "," && !isInQuote) {
				addColumn();
				continue;
			}
			if (curr === "\"" && next === "\"" && isInQuote) {
				columnText += "\"";
				i += 1;
				continue;
			}
			if (curr === "\"") {
				isInQuote = !isInQuote;
				continue;
			}
			columnText += curr;
		}
		addColumn();
		addRow();
		return rows;
	}
	//#endregion
	//#region src/Generator/NodeGenerators/tableGenerators.ts
	var tableGenerators = createNodeGenerators("Table", (generatorState, node, directiveNode) => {
		const tableAlign = directiveNode?.config?.getField("align") ?? null;
		const tableWidth = directiveNode?.config?.getField("width") ?? null;
		const colWidths = getColWidths(generatorState, directiveNode, true);
		const tableAttrs = new HtmlAttributeStore();
		if (tableWidth) tableAttrs.set("style", getCssWidth(tableWidth));
		generatorState.useNoLineBreaksBetweenBlocks(() => {
			generatorState.writeLineHtmlTagWithAttr("table", node, tableAttrs, () => {
				if (directiveNode?.initContent) generatorState.writeLineHtmlTag("caption", null, () => {
					generatorState.visitNodes(directiveNode.initContent);
				});
				if (node.headRows.length > 0) generatorState.writeLineHtmlTag("thead", null, () => {
					generateTableRows(generatorState, node.headRows, "th", colWidths, tableAlign);
				});
				if (node.bodyRows.length > 0) generatorState.writeLineHtmlTag("tbody", null, () => {
					generateTableRows(generatorState, node.bodyRows, "td", colWidths, tableAlign);
				});
			});
		});
	}, (generatorState, node, directiveNode) => {
		if (directiveNode || node.isComplexTable) generatorState.useForcedHtmlMode(() => {
			tableGenerators.htmlGenerator.generate(generatorState, node, directiveNode);
		});
		else generatorState.useNoLineBreaksBetweenBlocks(() => {
			generatorState.visitNodes(node.children);
		});
	});
	var listTableGenerators = createNodeGenerators("BulletList", (generatorState, node, directiveNode) => {
		const numHeadRows = parseInt(directiveNode.config?.getField("header-rows") ?? "0");
		const tableAlign = directiveNode.config?.getField("align") ?? null;
		const tableWidth = directiveNode.config?.getField("width") ?? null;
		const colWidths = getColWidths(generatorState, directiveNode, false);
		const headRows = node.children.slice(0, numHeadRows);
		const bodyRows = node.children.slice(numHeadRows);
		const tableAttrs = new HtmlAttributeStore();
		if (tableWidth) tableAttrs.set("style", getCssWidth(tableWidth));
		generatorState.useNoLineBreaksBetweenBlocks(() => {
			generatorState.writeLineHtmlTagWithAttr("table", node, tableAttrs, () => {
				if (directiveNode.initContent.length > 0) generatorState.writeLineHtmlTag("caption", null, () => {
					generatorState.visitNodes(directiveNode.initContent);
				});
				if (headRows.length > 0) generatorState.writeLineHtmlTag("thead", null, () => {
					generateListTableRows(generatorState, headRows, "th", colWidths, tableAlign);
				});
				if (bodyRows.length > 0) generatorState.writeLineHtmlTag("tbody", null, () => {
					generateListTableRows(generatorState, bodyRows, "td", colWidths, tableAlign);
				});
			});
		});
	});
	var csvTableGenerators = createNodeGenerators("Paragraph", (generatorState, node, directiveNode) => {
		const numHeadRows = parseInt(directiveNode.config?.getField("header-rows") ?? "0");
		const tableAlign = directiveNode.config?.getField("align") ?? null;
		const tableWidth = directiveNode.config?.getField("width") ?? null;
		const colWidths = getColWidths(generatorState, directiveNode, false);
		const explicitHeaderRows = parseCsv(directiveNode.config?.getField("header"));
		const csvRows = parseCsv(node.rawTextContent);
		const headRows = csvRows.slice(0, numHeadRows);
		const bodyRows = csvRows.slice(numHeadRows);
		const numColumns = Math.max(...csvRows.map((row) => row.length), explicitHeaderRows?.length ?? 0);
		const tableAttrs = new HtmlAttributeStore();
		if (tableWidth) tableAttrs.set("style", getCssWidth(tableWidth));
		generatorState.useNoLineBreaksBetweenBlocks(() => {
			generatorState.writeLineHtmlTagWithAttr("table", node, tableAttrs, () => {
				if (directiveNode.initContent.length > 0) generatorState.writeLineHtmlTag("caption", null, () => {
					generatorState.visitNodes(directiveNode.initContent);
				});
				if (explicitHeaderRows.length > 0 || headRows.length > 0) generatorState.writeLineHtmlTag("thead", null, () => {
					for (const headRow of explicitHeaderRows) generateCsvTableRow(generatorState, headRow, numColumns, "th", colWidths, tableAlign);
					for (const headRow of headRows) generateCsvTableRow(generatorState, headRow, numColumns, "th", colWidths, tableAlign);
				});
				if (bodyRows.length > 0) generatorState.writeLineHtmlTag("tbody", null, () => {
					for (const bodyRow of bodyRows) generateCsvTableRow(generatorState, bodyRow, numColumns, "td", colWidths, tableAlign);
				});
			});
		});
	});
	var tableRowGenerators = createNodeGenerators("TableRow", (generatorState, node) => {
		throw new RstGeneratorError(generatorState, node, "This should not be called directly");
	}, (generatorState, node) => {
		generatorState.writeLineVisitor(() => {
			for (const cell of node.children) {
				generatorState.writeText("|");
				generatorState.visitNode(cell);
			}
			generatorState.writeText("|");
		});
		if (node.getMyIndexInParent() === 0) generatorState.writeLineVisitor(() => {
			for (let i = 0; i < node.children.length; i++) {
				generatorState.writeText("|");
				generatorState.writeText(" --- ");
			}
			generatorState.writeText("|");
		});
	});
	var tableCellGenerators = createNodeGenerators("TableCell", (generatorState, node) => {
		throw new RstGeneratorError(generatorState, node, "This should not be called directly");
	}, (generatorState, node) => {
		const cellText = generatorState.getChildrenText(() => {
			for (let i = 0; i < node.children.length; i++) {
				const child = node.children[i];
				if (!(child instanceof RstParagraph)) throw new RstGeneratorError(generatorState, "Cannot render non-paragraphs in Markdown tables");
				if (i > 0) generatorState.writeText("<br>");
				generatorState.visitNodes(child.children);
			}
		});
		generatorState.writeText(` ${cellText.replaceAll("\n", " ")} `);
	});
	function getCssWidth(str) {
		const numVal = parseInt(str);
		if (isNaN(numVal)) return `width:${str};`;
		else return `width:${numVal}%;`;
	}
	function getColWidths(generatorState, directiveNode, allowGridValue) {
		const rawWidths = directiveNode?.config?.getField("widths");
		if (!rawWidths || rawWidths === "auto") return [];
		if (allowGridValue && rawWidths === "grid") {
			const table = directiveNode?.children.at(0);
			assertNode(generatorState, table, "Table");
			let totalWidth = 0;
			const cellWidths = new Array();
			for (const cell of table.children[0].children) {
				assertNode(generatorState, cell, "TableCell");
				totalWidth += cell.characterWidth;
				cellWidths.push(cell.characterWidth);
			}
			return cellWidths.map((width) => (width / totalWidth * 100).toString());
		}
		return rawWidths.split(" ");
	}
	function generateTableRows(generatorState, rowNodes, cellTag, colWidths, tableAlign) {
		for (const rowNode of rowNodes) {
			assertNode(generatorState, rowNode, "TableRow");
			generatorState.writeLineHtmlTag("tr", rowNode, () => {
				for (const [idx, cellNode] of rowNode.children.entries()) {
					assertNode(generatorState, cellNode, "TableCell");
					const attrs = new HtmlAttributeStore();
					if (cellNode.rowSpan > 1) attrs.set("rowspan", cellNode.rowSpan.toString());
					if (cellNode.colSpan > 1) attrs.set("colspan", cellNode.colSpan.toString());
					if (colWidths.length > 0) attrs.append("style", getCssWidth(colWidths[idx]));
					if (tableAlign) attrs.append("style", `text-align:${tableAlign};`);
					generatorState.writeLineHtmlTagWithAttr(cellTag, cellNode, attrs, () => {
						generatorState.visitNodes(cellNode.children);
					});
				}
			});
		}
	}
	function generateListTableRows(generatorState, rowNodes, cellTag, colWidths, tableAlign) {
		for (const rowNode of rowNodes) {
			assertNode(generatorState, rowNode, "BulletListItem", 1);
			const colList = rowNode.children[0];
			assertNode(generatorState, colList, "BulletList");
			if (colWidths.length > 0 && colList.children.length !== colWidths.length) throw new RstGeneratorError(generatorState, `Expected ${colList.children.length} widths but only got ${colWidths.length}`);
			generatorState.writeLineHtmlTag("tr", colList, () => {
				for (const [idx, cellNode] of colList.children.entries()) {
					const attrs = new HtmlAttributeStore();
					if (colWidths.length > 0) attrs.append("style", getCssWidth(colWidths[idx]));
					if (tableAlign) attrs.append("style", `text-align:${tableAlign};`);
					generatorState.writeLineHtmlTagWithAttr(cellTag, cellNode, attrs, () => {
						generatorState.visitNodes(cellNode.children);
					});
				}
			});
		}
	}
	function generateCsvTableRow(generatorState, columns, numColumns, cellTag, colWidths, tableAlign) {
		for (let i = columns.length; i < numColumns; i++) columns.push("");
		generatorState.writeLineHtmlTag("tr", null, () => {
			for (let idx = 0; idx < columns.length; idx++) {
				const attrs = new HtmlAttributeStore();
				if (colWidths.length > 0) attrs.append("style", getCssWidth(colWidths[idx]));
				if (tableAlign) attrs.append("style", `text-align:${tableAlign};`);
				generatorState.writeLineHtmlTagWithAttr(cellTag, null, attrs, () => {
					generatorState.writeLine(columns[idx]);
				});
			}
		});
	}
	//#endregion
	//#region src/Plugins/Table/TablePlugin.ts
	var TABLE_DIRECTIVE = "table";
	var tableDirectiveGenerators = createDirectiveGenerators([TABLE_DIRECTIVE], (generatorState, node) => {
		const table = getTableNode(generatorState, node);
		tableGenerators.htmlGenerator.generate(generatorState, table, node);
	}, (generatorState, node) => {
		const table = getTableNode(generatorState, node);
		tableGenerators.mdGenerator.generate(generatorState, table, node);
	});
	var LIST_TABLE_DIRECTIVE = "list-table";
	var listTableDirectiveGenerators = createDirectiveGenerators([LIST_TABLE_DIRECTIVE], (generatorState, node) => {
		const list = getListTableNode(generatorState, node);
		listTableGenerators.htmlGenerator.generate(generatorState, list, node);
	}, (generatorState, node) => {
		const list = getListTableNode(generatorState, node);
		listTableGenerators.mdGenerator.generate(generatorState, list, node);
	});
	var CSV_TABLE_DIRECTIVE = "csv-table";
	var tableDirectivePlugin = createRstCompilerPlugins({
		directiveGenerators: [
			tableDirectiveGenerators,
			listTableDirectiveGenerators,
			createDirectiveGenerators([CSV_TABLE_DIRECTIVE], (generatorState, node) => {
				const paragraph = getCsvTableNode(generatorState, node);
				csvTableGenerators.htmlGenerator.generate(generatorState, paragraph, node);
			}, (generatorState, node) => {
				const paragraph = getCsvTableNode(generatorState, node);
				csvTableGenerators.mdGenerator.generate(generatorState, paragraph, node);
			})
		],
		onBeforeParse: (parserOption) => {
			parserOption.directivesWithInitContent.push(TABLE_DIRECTIVE);
			parserOption.directivesWithInitContent.push(LIST_TABLE_DIRECTIVE);
			parserOption.directivesWithInitContent.push(CSV_TABLE_DIRECTIVE);
		}
	});
	function getTableNode(generatorState, directiveNode) {
		assertNode(generatorState, directiveNode, "Directive", 1);
		const table = directiveNode.children[0];
		assertNode(generatorState, table, "Table");
		return table;
	}
	function getListTableNode(generatorState, directiveNode) {
		assertNode(generatorState, directiveNode, "Directive", 1);
		const list = directiveNode.children[0];
		assertNode(generatorState, list, "BulletList");
		return list;
	}
	function getCsvTableNode(generatorState, directiveNode) {
		assertNode(generatorState, directiveNode, "Directive", 1);
		const paragraph = directiveNode.children[0];
		assertNode(generatorState, paragraph, "Paragraph");
		return paragraph;
	}
	//#endregion
	//#region src/Plugins/RawText/RawTextPlugin.ts
	var rawDirectiveGenerators = createDirectiveGenerators(["raw"], (generatorState, node) => {
		if (node.initContentText !== "html") return;
		generatorState.writeLine(node.rawBodyText);
	}, (generatorState, node) => {
		if (![
			"html",
			"md",
			"markdown"
		].includes(node.initContentText)) return;
		generatorState.writeLine(node.rawBodyText);
	});
	var rawInterpretedTextGenerators = createInterpretedTextGenerators(["raw"], (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(node.rawTextContent);
	}, (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(node.rawTextContent);
	});
	var rawTextPlugins = createRstCompilerPlugins({
		directiveGenerators: [rawDirectiveGenerators],
		interpretedTextGenerators: [rawInterpretedTextGenerators],
		onBeforeParse: (parserOption) => {
			for (const directive of rawDirectiveGenerators.directives) {
				parserOption.directivesWithRawText.push(directive);
				parserOption.directivesWithInitContent.push(directive);
			}
		}
	});
	//#endregion
	//#region src/Plugins/Video/VideoPlugin.ts
	var videoDirectiveGenerators = createDirectiveGenerators(["video"], (generatorState, node) => {
		const altText = node.config?.getField("alt");
		const htmlClass = node.config?.getField("class");
		const preloadSetting = node.config?.getField("preload");
		const enableMute = node.config?.hasField("muted");
		const enableControls = !node.config?.hasField("nocontrols");
		const enableAutoPlay = node.config?.hasField("autoplay");
		const enableLoop = node.config?.hasField("loop");
		const videoAttrs = new HtmlAttributeStore();
		if (htmlClass) videoAttrs.set("class", htmlClass);
		if (preloadSetting) videoAttrs.set("preload", preloadSetting);
		if (enableMute) videoAttrs.set("muted", "true");
		if (enableControls) videoAttrs.set("controls", "true");
		if (enableAutoPlay) videoAttrs.set("autoplay", "true");
		if (enableLoop) videoAttrs.set("loop", "true");
		generatorState.writeLineHtmlTagWithAttr("video", node, videoAttrs, () => {
			const videoUrl = node.initContentText;
			const videoExt = /\.(?<videoExt>\w+)/.exec(videoUrl)?.groups?.videoExt;
			if (!videoExt) throw new RstGeneratorError(generatorState, node, "Failed to get video extension");
			const sourceAttrs = new HtmlAttributeStore();
			sourceAttrs.set("src", videoUrl);
			sourceAttrs.set("type", `video/${videoExt}`);
			generatorState.writeLineHtmlTagWithAttr("source", null, sourceAttrs);
			if (altText) generatorState.writeLineHtmlTag("p", null, () => {
				generatorState.writeLine(altText);
			});
		});
	});
	var videoDirectivePlugins = createRstCompilerPlugins({
		directiveGenerators: [videoDirectiveGenerators],
		onBeforeParse: (parserOption) => {
			for (const directive of videoDirectiveGenerators.directives) parserOption.directivesWithInitContent.push(directive);
		}
	});
	//#endregion
	//#region src/Plugins/InterpretedText/PepRfcPlugin.ts
	var pepRe = /^(?<pep>\d+)$/;
	var rfcRe = /^(?<rfc>\d+)(?<anchor>#.+)?$/;
	var pepInterpretedTextGenerators = createInterpretedTextGenerators(["pep-reference", "PEP"], (generatorState, node) => {
		const { label, url } = getPepInfo(generatorState, node);
		generatorState.writeTextWithLinePrefix(`<a href="${url}">${label}</a>`);
	}, (generatorState, node) => {
		const { label, url } = getPepInfo(generatorState, node);
		generatorState.writeTextWithLinePrefix(`[${label}](${url})`);
	});
	var rfcInterpretedTextGenerators = createInterpretedTextGenerators(["rfc-reference", "RFC"], (generatorState, node) => {
		const { label, url } = getRfcInfo(generatorState, node);
		generatorState.writeTextWithLinePrefix(`<a href="${url}">${label}</a>`);
	}, (generatorState, node) => {
		const { label, url } = getRfcInfo(generatorState, node);
		generatorState.writeTextWithLinePrefix(`[${label}](${url})`);
	});
	var pepRfcInterpretedTextPlugins = createRstCompilerPlugins({
		interpretedTextGenerators: [pepInterpretedTextGenerators, rfcInterpretedTextGenerators],
		isValidInterpretedText: (rawBodyText, role) => {
			if (pepInterpretedTextGenerators.roles.includes(role)) return pepRe.test(rawBodyText);
			if (rfcInterpretedTextGenerators.roles.includes(role)) return rfcRe.test(rawBodyText);
			return null;
		}
	});
	function getPepInfo(generatorState, node) {
		const pep = pepRe.exec(node.textContent)?.groups?.pep;
		if (!pep) throw new RstGeneratorError(generatorState, "Invalid PEP");
		return {
			label: `PEP ${pep}`,
			url: `https://peps.python.org/pep-${pep.padStart(4, "0")}`
		};
	}
	function getRfcInfo(generatorState, node) {
		const match = rfcRe.exec(node.textContent);
		const rfc = match?.groups?.rfc;
		if (!rfc) throw new RstGeneratorError(generatorState, "Invalid RFC");
		const label = `RFC ${rfc}`;
		const anchor = match?.groups?.anchor;
		return {
			label,
			url: anchor ? `https://tools.ietf.org/html/rfc${rfc}.html#${anchor}` : `https://tools.ietf.org/html/rfc${rfc}.html`
		};
	}
	//#endregion
	//#region src/utils/parseAbbr.ts
	var abbrRe = /* @__PURE__ */ new RegExp("^(?<shortForm>(?:.|\n)+?)(\\s?(?<!\\\\)\\((?<longForm>.+)(?<!\\\\)\\))?$");
	function parseAbbr(rawText) {
		const abbrMatch = abbrRe.exec(rawText);
		const rawShortForm = abbrMatch?.groups?.shortForm ?? rawText;
		const rawLongForm = abbrMatch?.groups?.longForm ?? "";
		return {
			shortForm: removeEscapeChar(rawShortForm),
			longForm: removeEscapeChar(rawLongForm)
		};
	}
	//#endregion
	//#region src/Plugins/InterpretedText/InterpretedTextPlugin.ts
	var interpretedTextPlugins = createRstCompilerPlugins({ interpretedTextGenerators: [
		createInterpretedTextGenerators([
			"abbreviation",
			"abbr",
			"ab"
		], (generatorState, node) => {
			const abbr = parseAbbr(node.rawTextContent);
			if (abbr.longForm) generatorState.writeTextWithLinePrefix(`<abbr title="${sanitizeHtml(abbr.longForm)}">${sanitizeHtml(abbr.shortForm)}</abbr>`);
			else generatorState.writeTextWithLinePrefix(`<abbr>${sanitizeHtml(abbr.shortForm)}</abbr>`);
		}),
		createInterpretedTextGenerators(["acronym", "ac"], (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`<abbr>${sanitizeHtml(node.textContent)}</abbr>`);
		}, (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`*${sanitizeHtml(node.textContent)}*`);
		}),
		createInterpretedTextGenerators(["doc"], (generatorState, node) => {
			const { label, target } = parseEmbededRef(node.rawTextContent);
			const { externalUrl, externalLabel } = generatorState.resolveExternalDoc(node, target);
			const displayLabel = label === target ? externalLabel ?? label : label;
			generatorState.writeTextWithLinePrefix(`<a href="${externalUrl}">${sanitizeHtml(displayLabel)}</a>`);
		}, (generatorState, node) => {
			const { label, target } = parseEmbededRef(node.rawTextContent);
			const { externalUrl, externalLabel } = generatorState.resolveExternalDoc(node, target);
			const displayLabel = label === target ? externalLabel ?? label : label;
			generatorState.writeTextWithLinePrefix(`[${sanitizeHtml(displayLabel)}](${externalUrl})`);
		}),
		createInterpretedTextGenerators(["download"], (generatorState, node) => {
			const { label, target } = parseEmbededRef(node.rawTextContent);
			const { downloadDest, fileName } = generatorState.registerDownload(target);
			generatorState.writeTextWithLinePrefix(`<a href="${downloadDest}" download="${fileName}">${sanitizeHtml(label)}</a>`);
		}),
		createInterpretedTextGenerators(["emphasis"], (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`<em>${sanitizeHtml(node.textContent)}</em>`);
		}, (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`*${sanitizeHtml(node.textContent)}*`);
		}),
		createInterpretedTextGenerators(["kbd"], (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`<kbd>${sanitizeHtml(node.textContent)}</kbd>`);
		}, (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`\`${node.textContent}\``);
		}),
		createInterpretedTextGenerators(["literal"], (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`<span class="${generatorState.opts.htmlClass.literalInline}">${sanitizeHtml(node.textContent)}</span>`);
		}, (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`\`${node.textContent}\``);
		}),
		createInterpretedTextGenerators(["ref"], (generatorState, node) => {
			const { label, target } = parseEmbededRef(node.rawTextContent);
			const simpleName = normalizeSimpleName(target);
			const { externalUrl, externalLabel } = generatorState.resolveExternalRef(node, simpleName);
			generatorState.writeTextWithLinePrefix(`<a href="${externalUrl}">${sanitizeHtml(externalLabel ?? label)}</a>`);
		}, (generatorState, node) => {
			const { label, target } = parseEmbededRef(node.rawTextContent);
			const simpleName = normalizeSimpleName(target);
			const { externalUrl, externalLabel } = generatorState.resolveExternalRef(node, simpleName);
			generatorState.writeTextWithLinePrefix(`[${sanitizeHtml(externalLabel ?? label)}](${externalUrl})`);
		}),
		createInterpretedTextGenerators(["strong"], (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`<strong>${sanitizeHtml(node.textContent)}</strong>`);
		}, (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`**${sanitizeHtml(node.textContent)}**`);
		}),
		createInterpretedTextGenerators(["subscript", "sub"], (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`<sub>${sanitizeHtml(node.textContent)}</sub>`);
		}, (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`~${sanitizeHtml(node.textContent)}~`);
		}),
		createInterpretedTextGenerators(["superscript", "sup"], (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`<sup>${sanitizeHtml(node.textContent)}</sup>`);
		}, (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`^${sanitizeHtml(node.textContent)}^`);
		}),
		createInterpretedTextGenerators([
			"title-reference",
			"title",
			"t"
		], (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`<cite>${sanitizeHtml(node.textContent)}</cite>`);
		}, (generatorState, node) => {
			generatorState.writeTextWithLinePrefix(`*${sanitizeHtml(node.textContent)}*`);
		})
	] });
	//#endregion
	//#region src/Plugins/Rubric/RubricPlugin.ts
	var RUBRIC_DIRECTIVE = "rubric";
	var rubricDirectivePlugin = createRstCompilerPlugins({
		directiveGenerators: [createDirectiveGenerators([RUBRIC_DIRECTIVE], (generatorState, node) => {
			const level = getRubricLevel(node);
			generatorState.writeLineHtmlTag(`h${level}`, node, () => {
				generatorState.writeLineVisitor(() => {
					generatorState.writeText(node.initContentText);
				});
			});
		}, (generatorState, node) => {
			const level = getRubricLevel(node);
			generatorState.writeLineVisitor(() => {
				generatorState.writeText("#".repeat(level));
				generatorState.writeText(" ");
				generatorState.writeText(node.initContentText);
			});
		})],
		onBeforeParse: (parserOption) => {
			parserOption.directivesWithInitContent.push(RUBRIC_DIRECTIVE);
		}
	});
	function getRubricLevel(directiveNode) {
		const levelStr = directiveNode.config?.getField("heading-level");
		if (!levelStr) return 1;
		const level = parseInt(levelStr);
		if (isNaN(level)) return 1;
		return level;
	}
	//#endregion
	//#region src/Plugins/Contents/TocTree.ts
	function generateLocalToc(node, maxLevel) {
		const localLevel = findPrevSection(node)?.level;
		return groupSectionsToTocTree(findSubSections(node, localLevel).filter((section) => section.level <= maxLevel));
	}
	function generateGlobalToc(node, maxLevel) {
		return groupSectionsToTocTree(node.getRoot().findAllChildren("Section").filter((section) => section.level <= maxLevel));
	}
	function findPrevSection(node) {
		let currNode = node;
		while (true) {
			if (!currNode) return null;
			if (currNode.nodeType === "Section") return currNode;
			currNode = currNode?.getPrevNodeInTree() ?? null;
		}
	}
	function findSubSections(node, localLevel) {
		const foundNodes = new Array();
		let currNode = node;
		while (currNode) {
			if (currNode.nodeType === "Section") {
				const section = currNode;
				if (localLevel !== void 0 && section.level <= localLevel) break;
				foundNodes.push(section);
			}
			currNode = currNode.getNextNodeInTree();
		}
		return foundNodes;
	}
	function groupSectionsToTocTree(sections) {
		if (sections.length === 0) return [];
		if (sections.length === 1) return [{
			section: sections[0],
			children: []
		}];
		const trees = new Array();
		let idx = 0;
		while (idx < sections.length) {
			const currIdx = idx;
			const currLevel = sections[idx].level;
			idx += 1;
			while (idx < sections.length && sections[idx].level > currLevel) idx += 1;
			trees.push({
				section: sections[currIdx],
				children: groupSectionsToTocTree(sections.slice(currIdx + 1, idx))
			});
		}
		return trees;
	}
	//#endregion
	//#region src/Plugins/Contents/ContentsPlugin.ts
	var CONTENTS_DIRECTIVE = "contents";
	var contentsDirectivePlugins = createRstCompilerPlugins({
		directiveGenerators: [createDirectiveGenerators([CONTENTS_DIRECTIVE], (generatorState, node) => {
			const maxDepth = parseInt(node.config?.getField("depth") ?? "6");
			const trees = node.config?.hasField("local") ? generateLocalToc(node, maxDepth) : generateGlobalToc(node, maxDepth);
			if (!node.initContentText && trees.length === 0) {
				generatorState.writeLineHtmlComment(node.toShortString());
				return;
			}
			const attrs = new HtmlAttributeStore({ class: "contents" });
			const htmlId = generatorState.htmlAttrResolver.getNodeHtmlId(node);
			if (htmlId) attrs.set("id", htmlId);
			generatorState.writeLineHtmlTagWithAttr("div", node, attrs, () => {
				if (node.initContentText) generatorState.writeLineHtmlTagWithAttr("p", null, new HtmlAttributeStore({ class: "title" }), () => {
					generatorState.writeLine(node.initContentText);
				});
				if (trees.length > 0) generatorState.writeLineHtmlTag("ul", null, () => {
					for (const tree of trees) generateHtmlTocTree(generatorState, tree);
				});
			});
		})],
		onBeforeParse: (parserOption) => {
			parserOption.directivesWithInitContent.push(CONTENTS_DIRECTIVE);
		},
		onParse: (parserOutput) => {
			const contentsDirectives = parserOutput.root.findAllChildren("Directive").filter((node) => node.directive === CONTENTS_DIRECTIVE);
			for (const directiveNode of contentsDirectives) {
				const simpleName = getContentsDirectiveSimpleName(directiveNode);
				if (!simpleName) continue;
				parserOutput.simpleNameResolver.registerExplicitNode(directiveNode, simpleName);
				parserOutput.simpleNameResolver.registerNodeAsLinkable(directiveNode, simpleName, true);
			}
		}
	});
	function getContentsDirectiveSimpleName(node) {
		if (!(node instanceof RstDirective)) return null;
		if (node.directive !== CONTENTS_DIRECTIVE) return null;
		const name = node.initContentText;
		if (!name) return null;
		return normalizeSimpleName(name);
	}
	function generateHtmlTocTree(generatorState, tree) {
		generatorState.writeLineHtmlTag("li", null, () => {
			generatorState.writeLineHtmlTag("p", null, () => {
				const attrs = new HtmlAttributeStore({ href: generatorState.resolveNodeToUrl(tree.section) });
				generatorState.writeLineHtmlTagWithAttr("a", null, attrs, () => {
					generatorState.writeLineVisitor(() => {
						generatorState.visitNodes(tree.section.children);
					});
				});
			});
			if (tree.children.length > 0) generatorState.writeLineHtmlTag("ul", null, () => {
				for (const childTree of tree.children) generateHtmlTocTree(generatorState, childTree);
			});
		});
	}
	//#endregion
	//#region src/Parser/NodeParsers/citationGroupParser.ts
	var citationDefRe = new RegExp(`^ *\\.\\. +\\[(?<label>${simpleNameReStr})\\] +(?<firstLineText>.+)\$`);
	var citationGroupParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		const citationDefs = new Array();
		while (true) {
			parserState.consumeAllNewLines();
			const citationDef = parseCitationDef(parserState, indentSize);
			if (!citationDef) break;
			citationDefs.push(citationDef);
		}
		if (citationDefs.length === 0) return null;
		const endLineIdx = parserState.lineIdx;
		return new RstCitationDefGroup(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, citationDefs);
	} };
	function parseCitationDef(parserState, indentSize) {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(citationDefRe);
		if (!firstLineMatches) return null;
		const rawLabel = firstLineMatches.groups?.label;
		if (!rawLabel) return null;
		parserState.consume();
		const firstLineText = firstLineMatches.groups?.firstLineText ?? "";
		const bodyIndentSize = parserState.peekNestedIndentSize(indentSize);
		const initContent = parserState.parseInitContent(bodyIndentSize, firstLineText, startLineIdx);
		const children = parserState.parseBodyNodes(bodyIndentSize, "CitationDef", initContent);
		const endLineIdx = parserState.lineIdx;
		return new RstCitationDef(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, children, rawLabel);
	}
	//#endregion
	//#region src/Parser/NodeParsers/directiveParser.ts
	var directiveRe = /* @__PURE__ */ new RegExp("^ *\\.\\. +(?<directive>\\S+) ?(?<!\\\\)::(?: (?<firstLineText>.*))?$");
	var directiveParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(directiveRe);
		if (!firstLineMatches) return null;
		const directive = firstLineMatches.groups?.directive.toLowerCase();
		if (!directive) return null;
		parserState.consume();
		const firstLineText = firstLineMatches.groups?.firstLineText ?? "";
		const bodyIndentSize = parserState.peekNestedIndentSize(indentSize);
		const initContent = parserState.parseInitContent(bodyIndentSize, firstLineText, startLineIdx);
		const directiveConfig = fieldListParser.parse(parserState, bodyIndentSize, "Directive");
		const isInvisibleContent = parserState.opts.directivesWithInvisibleContent.includes(directive);
		const hasInitContent = parserState.opts.directivesWithInitContent.includes(directive);
		const directiveInitContent = hasInitContent ? initContent : [];
		const directiveChildren = hasInitContent ? [] : initContent;
		if (parserState.opts.directivesWithRawText.includes(directive)) {
			const rawBodyText = parserState.parseBodyText(bodyIndentSize, "Directive");
			const endLineIdx = parserState.lineIdx;
			return new RstDirective(parserState.registrar, {
				startLineIdx,
				endLineIdx
			}, directiveChildren, directive, isInvisibleContent, directiveInitContent, directiveConfig, rawBodyText);
		} else {
			const children = parserState.parseBodyNodes(bodyIndentSize, "Directive", directiveChildren);
			const endLineIdx = parserState.lineIdx;
			return new RstDirective(parserState.registrar, {
				startLineIdx,
				endLineIdx
			}, children, directive, isInvisibleContent, directiveInitContent, directiveConfig, "");
		}
	} };
	//#endregion
	//#region src/Parser/NodeParsers/footnoteDefGroupParser.ts
	var footnoteDefRe = new RegExp(`^ *\\.\\. +\\[(?<label>[0-9]+|#(${simpleNameReStr})?|\\*)\\] +(?<firstLineText>.+)\$`);
	var footnoteDefGroupParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		const footnoteDefs = new Array();
		while (true) {
			parserState.consumeAllNewLines();
			const footnoteDef = parseFootnoteDef(parserState, indentSize);
			if (!footnoteDef) break;
			footnoteDefs.push(footnoteDef);
		}
		if (footnoteDefs.length === 0) return null;
		const endLineIdx = parserState.lineIdx;
		return new RstFootnoteDefGroup(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, footnoteDefs);
	} };
	function parseFootnoteDef(parserState, indentSize) {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(footnoteDefRe);
		if (!firstLineMatches) return null;
		const rawLabel = firstLineMatches.groups?.label;
		if (!rawLabel) return null;
		parserState.consume();
		const firstLineText = firstLineMatches.groups?.firstLineText ?? "";
		const bodyIndentSize = parserState.peekNestedIndentSize(indentSize);
		const initContent = parserState.parseInitContent(bodyIndentSize, firstLineText, startLineIdx);
		const children = parserState.parseBodyNodes(bodyIndentSize, "FootnoteDef", initContent);
		const endLineIdx = parserState.lineIdx;
		return new RstFootnoteDef(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, children, rawLabel);
	}
	//#endregion
	//#region src/Parser/NodeParsers/commentParser.ts
	var commentRe = /^(?<indent>[ ]*\.\.)(?: (?<commentText>.*))?$/;
	var commentParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(commentRe);
		if (!firstLineMatches) return null;
		parserState.consume();
		const firstLineText = firstLineMatches.groups?.commentText;
		const bodyIndentSize = indentSize + 2;
		const restOfCommentLines = new Array();
		while (parserState.peekIsContent() && parserState.peekIsAtleastIndented(bodyIndentSize) || parserState.peekIsNewLine()) {
			const line = parserState.consume();
			restOfCommentLines.push(line.str);
		}
		const commonIndentSize = (() => {
			if (firstLineText) return indentSize + 3;
			let smallestIndent = Number.MAX_SAFE_INTEGER;
			for (const line of restOfCommentLines) {
				if (!line) continue;
				const lineIndent = line.search(/\S|$/) ?? 0;
				smallestIndent = Math.min(smallestIndent, lineIndent);
			}
			return smallestIndent;
		})();
		const commentText = [firstLineText, restOfCommentLines.map((line) => line.substring(commonIndentSize)).join("\n")].filter((s) => Boolean(s)).join("\n");
		const endLineIdx = parserState.lineIdx;
		return new RstComment(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, commentText);
	} };
	//#endregion
	//#region src/Parser/NodeParsers/hyperlinkTargetParser.ts
	var explicitHyperlinkTargetRe = /* @__PURE__ */ new RegExp("^ *\\.\\. +_(?:(?<anonymousName>_)|`(?<phraseName>(?:\\`|[^`])+)`|(?<linkName>(?:\\:|[^:])+))(?<!\\\\):(?: (?<firstLineText>.*))?$");
	var anonymousHyperlinkTargetRe = /^ *__(?: (?<hyperlinkTarget>.+))?$/;
	var hyperlinkTargetParser = { parse: (parserState, indentSize) => {
		return parseExplicitTarget(parserState, indentSize) ?? parseAnonymousTarget(parserState, indentSize);
	} };
	function parseExplicitTarget(parserState, indentSize) {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(explicitHyperlinkTargetRe);
		if (!firstLineMatches) return null;
		const rawLabel = firstLineMatches.groups?.anonymousName ?? firstLineMatches.groups?.phraseName ?? firstLineMatches.groups?.linkName;
		if (!rawLabel) return null;
		parserState.consume();
		const firstLineText = firstLineMatches.groups?.firstLineText ?? "";
		const bodyIndentSize = parserState.peekNestedIndentSize(indentSize);
		const linkText = parserState.parseInitContentText(bodyIndentSize, firstLineText, false);
		const endLineIdx = parserState.lineIdx;
		return new RstHyperlinkTarget(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, rawLabel, linkText);
	}
	function parseAnonymousTarget(parserState, indentSize) {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(anonymousHyperlinkTargetRe);
		if (!firstLineMatches) return null;
		parserState.consume();
		const hyperlinkTarget = firstLineMatches.groups?.hyperlinkTarget ?? "";
		const endLineIdx = parserState.lineIdx;
		return new RstHyperlinkTarget(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, "_", hyperlinkTarget);
	}
	//#endregion
	//#region src/Parser/NodeParsers/literalBlockParser.ts
	var quotedLiteralBlockRe = /^([ ]*)>+(?: .+)?$/;
	var literalBlockParser = { parse: (parserState, indentSize, parentType, prevNode) => {
		const startLineIdx = parserState.lineIdx;
		if (!(prevNode instanceof RstParagraph)) return null;
		const prevNodelastChild = prevNode.children.at(-1);
		if (prevNodelastChild?.nodeType !== "Text") return null;
		if (!prevNodelastChild.textContent.endsWith("::")) return null;
		const bodyIndentSize = parserState.peekNestedIndentSize(indentSize);
		let literalText = "";
		if (parserState.peekIsAtleastIndented(bodyIndentSize)) literalText = parserState.parseBodyText(bodyIndentSize, "LiteralBlock");
		else if (parserState.peekIsIndented(indentSize) && parserState.peekTest(quotedLiteralBlockRe)) literalText = parserState.parseBodyText(indentSize, "LiteralBlock", quotedLiteralBlockRe);
		else return null;
		const endLineIdx = parserState.lineIdx;
		return new RstLiteralBlock(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, literalText);
	} };
	//#endregion
	//#region src/Parser/NodeParsers/paragraphParser.ts
	var paragraphParser = { parse: (parserState, indentSize, parentType) => {
		const startLineIdx = parserState.lineIdx;
		const paragraphText = parserState.parseBodyText(indentSize, parentType, /^[^\n]+$/);
		const source = {
			startLineIdx,
			endLineIdx: parserState.lineIdx
		};
		return new RstParagraph(parserState.registrar, source, parserState.parseInlineNodes(paragraphText, source));
	} };
	//#endregion
	//#region src/utils/escapeForRegExp.ts
	function escapeForRegExp(str) {
		return str.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
	}
	//#endregion
	//#region src/Parser/NodeParsers/sectionParser.ts
	var sectionChars = [
		"=",
		"-",
		"`",
		":",
		".",
		"'",
		"\"",
		"~",
		"^",
		"_",
		"*",
		"+",
		"#"
	];
	var sectionMarkRe = new RegExp(`^(${sectionChars.map(escapeForRegExp).map((c) => `${c}{2,}`).join("|")})[ ]*$`);
	var sectionParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const section = getSectionInfo(parserState);
		if (!section) return null;
		parserState.advance(section.numLinesConsumed);
		const endLineIdx = parserState.lineIdx;
		const sectionTextNodes = parserState.parseInlineNodes(section.sectionText, {
			startLineIdx: startLineIdx + (section.hasOverline ? 1 : 0),
			endLineIdx: endLineIdx - 1
		});
		const sectionLevel = parserState.registerSectionMarker(section.sectionMarker);
		return new RstSection(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, sectionTextNodes, sectionLevel);
	} };
	function getSectionInfo(parserState) {
		let hasOverline;
		if (parserState.peekTest(sectionMarkRe, 0) && parserState.peekTest(sectionMarkRe, 2)) hasOverline = true;
		else if (parserState.peekTest(sectionMarkRe, 1)) hasOverline = false;
		else return null;
		if (hasOverline) {
			const overline = parserState.peek(0)?.str;
			const sectionText = parserState.peek(1)?.str;
			const underline = parserState.peek(2)?.str;
			if (overline !== underline) return null;
			if (sectionText === void 0 || underline === void 0) return null;
			return {
				hasOverline,
				sectionText,
				sectionMarker: underline[0],
				numLinesConsumed: 3
			};
		} else {
			const sectionText = parserState.peek(0)?.str;
			const underline = parserState.peek(1)?.str;
			if (sectionText === void 0 || underline === void 0) return null;
			return {
				hasOverline,
				sectionText,
				sectionMarker: underline[0],
				numLinesConsumed: 2
			};
		}
	}
	//#endregion
	//#region src/Parser/NodeParsers/substitutionDefParser.ts
	var substitutionDefRe = /* @__PURE__ */ new RegExp("^ *\\.\\. +\\|(?<needle>.+)\\| (?<directive>\\S+)(?<!\\\\)::(?: (?<firstLineText>.*))?$");
	var substitutionDefParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(substitutionDefRe);
		if (!firstLineMatches) return null;
		parserState.consume();
		const needle = firstLineMatches.groups?.needle ?? "";
		const directive = firstLineMatches.groups?.directive ?? "";
		const firstLineText = firstLineMatches.groups?.firstLineText ?? "";
		const bodyIndentSize = parserState.peekNestedIndentSize(indentSize);
		const initContent = parserState.parseInitContent(bodyIndentSize, firstLineText, startLineIdx);
		const directiveConfig = fieldListParser.parse(parserState, bodyIndentSize, "SubstitutionDef");
		const directiveInitContent = directive === "image" ? initContent : [];
		const directiveChildren = directive === "image" ? [] : initContent;
		const children = parserState.parseBodyNodes(bodyIndentSize, "SubstitutionDef", directiveChildren);
		const endLineIdx = parserState.lineIdx;
		return new RstSubstitutionDef(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, children, needle, directive, directiveInitContent, directiveConfig);
	} };
	//#endregion
	//#region src/Parser/NodeParsers/transitionParser.ts
	var transitionMarkRe = new RegExp(`^(${sectionChars.map(escapeForRegExp).map((c) => `${c}{4,}`).join("|")})[ ]*$`);
	var transitionParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		if (!parserState.peekTest(transitionMarkRe)) return null;
		parserState.consume();
		const endLineIdx = parserState.lineIdx;
		return new RstTransition(parserState.registrar, {
			startLineIdx,
			endLineIdx
		});
	} };
	//#endregion
	//#region src/Parser/NodeParsers/blockquoteAttributionParser.ts
	var blockquoteAttributonRe = /^([ ]*)(?<bulletAndSpace>---?[ ]+)(?<firstLineText>.+)$/;
	var blockquoteAttributionParser = {
		onParseShouldExitBody: true,
		parse: (parserState, indentSize, parentType) => {
			const startLineIdx = parserState.lineIdx;
			if (parentType !== "Blockquote") return null;
			if (!parserState.peekIsIndented(indentSize)) return null;
			const firstLineMatches = parserState.peekTest(blockquoteAttributonRe);
			if (!firstLineMatches) return null;
			parserState.consume();
			const bodyIndentSize = indentSize + (firstLineMatches.groups?.bulletAndSpace ?? "").length;
			const firstLineText = firstLineMatches.groups?.firstLineText ?? "";
			const attributionText = parserState.parseInitContentText(bodyIndentSize, firstLineText);
			const attributionTextSrc = {
				startLineIdx,
				endLineIdx: parserState.lineIdx
			};
			const attributionTextNodes = parserState.parseInlineNodes(attributionText, attributionTextSrc);
			return new RstBlockquoteAttribution(parserState.registrar, attributionTextSrc, attributionTextNodes);
		}
	};
	//#endregion
	//#region src/Parser/NodeParsers/blockquoteParser.ts
	var blockquoteParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		const nextIndentSize = indentSize + parserState.opts.inputIndentSize;
		if (!parserState.peekIsAtleastIndented(nextIndentSize)) return null;
		const children = parserState.parseBodyNodes(nextIndentSize, "Blockquote");
		const endLineIdx = parserState.lineIdx;
		return new RstBlockquote(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, children);
	} };
	//#endregion
	//#region src/Parser/NodeParsers/doctestBlockParser.ts
	var doctestBlockRe = /^([ ]*)>>> (.+)$/;
	var doctestBlockParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekTest(doctestBlockRe)) return null;
		const doctestBlockText = parserState.parseBodyText(indentSize, "DoctestBlock", /^[^\n]+$/);
		const endLineIdx = parserState.lineIdx;
		return new RstDoctestBlock(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, doctestBlockText);
	} };
	//#endregion
	//#region src/Parser/NodeParsers/lineBlockParser.ts
	var lineBlockRe = /^([ ]*)\|(?: (?<lineBlockIndent> *)(?<lineBlockText>.+))?$/;
	var lineBlockParser = { parse: (parserState, indentSize) => {
		return parseLineBlock(parserState, indentSize, 0);
	} };
	function parseLineBlock(parserState, indentSize, lineBlockIndentSize) {
		const startLineIdx = parserState.lineIdx;
		const lines = new Array();
		if (!parserState.peekIsIndented(indentSize)) return null;
		if (!parserState.peekTest(lineBlockRe)) return null;
		while (true) {
			if (parserState.peekIndentSize() < indentSize) break;
			const lineMatches = parserState.peekTest(lineBlockRe);
			if (!lineMatches) break;
			const nextBlockIndentSize = lineMatches.groups?.lineBlockIndent?.length ?? 0;
			if (nextBlockIndentSize < lineBlockIndentSize) break;
			if (nextBlockIndentSize >= lineBlockIndentSize + parserState.opts.inputIndentSize) {
				const innerBlock = parseLineBlock(parserState, indentSize, nextBlockIndentSize);
				if (!innerBlock) throw new RstParserError(parserState, "Failed to parseLineBlock");
				lines.push(innerBlock);
			} else {
				parserState.consume();
				const source = {
					startLineIdx: parserState.lineIdx - 1,
					endLineIdx: parserState.lineIdx
				};
				const lineText = lineMatches.groups?.lineBlockText ?? "";
				const lineTextNodes = parserState.parseInlineNodes(lineText, source);
				lines.push(new RstLineBlockLine(parserState.registrar, source, lineTextNodes));
			}
		}
		if (lines.length === 0) return null;
		const endLineIdx = parserState.lineIdx;
		return new RstLineBlock(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, lines);
	}
	//#endregion
	//#region src/utils/createBooleanTable.ts
	function createBooleanTable(numRows, numCols) {
		const ret = new Array();
		for (let i = 0; i < numRows - 1; i++) {
			ret.push(new Array());
			for (let j = 0; j < numCols - 1; j++) ret[i][j] = false;
		}
		return ret;
	}
	//#endregion
	//#region src/Parser/NodeParsers/tableGridParser.ts
	var gridTableRe = /^([ ]*)(?:\+-*)+\+[ ]*$/;
	var gridTableHeadSepRe = /^([ ]*)(?:\+=*)+\+[ ]*$/;
	var tableGridParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekTest(gridTableRe)) return null;
		const tableLines = new Array();
		while (parserState.peekIsContent() && parserState.peekIsIndented(indentSize)) {
			const lineText = parserState.consume().str.substring(indentSize);
			tableLines.push(lineText);
		}
		let headSeparatorLocation = -1;
		for (let i = 0; i < tableLines.length; i++) {
			if (!gridTableHeadSepRe.test(tableLines[i])) continue;
			if (headSeparatorLocation >= 0) throw new RstParserError(parserState, "Table has multiple head/body row separators");
			headSeparatorLocation = i;
			tableLines[i] = tableLines[i].replaceAll("=", "-");
		}
		const parseTableCell = (top, left, right, bot) => {
			let cellText = "";
			for (let row = top + 1; row < bot; row++) {
				const line = tableLines[row].substring(left + 1, right);
				if (line.length === 0) continue;
				cellText += line + "\n";
			}
			return parserState.parseRstToAst(cellText, startLineIdx + top + 1);
		};
		const numRows = tableLines.length;
		const numCols = tableLines[0].length;
		const tableRight = numCols - 1;
		const tableBottom = numRows - 1;
		const corners = new Array([0, 0]);
		const parsedCells = new Array();
		const scanTopLeft = (top, left, right, bot) => {
			for (let i = bot - 1; i >= top; i--) {
				const c = tableLines[i][left];
				if (c === "+") {} else if (c !== "|") return false;
			}
			return true;
		};
		const scanBotLeft = (top, left, right, bot) => {
			for (let i = right - 1; i >= left; i--) {
				const c = tableLines[bot][i];
				if (c === "+") {} else if (c !== "-") return false;
			}
			return scanTopLeft(top, left, right, bot);
		};
		const scanBotRight = (top, left, right) => {
			for (let i = top + 1; i <= tableBottom; i++) {
				const c = tableLines[i][right];
				if (c === "+") {
					if (scanBotLeft(top, left, right, i)) return [i, right];
				} else if (c !== "|") return null;
			}
			return null;
		};
		const scanTopRight = (top, left) => {
			for (let i = left + 1; i <= tableRight; i++) {
				const c = tableLines[top][i];
				if (c === "+") {
					const bottomRight = scanBotRight(top, left, i);
					if (bottomRight) return bottomRight;
				} else if (c !== "-") return null;
			}
			return null;
		};
		const done = createBooleanTable(numRows, numCols);
		while (corners.length > 0) {
			const [cornerTop, cornerLeft] = corners.shift() ?? [3735928559, 3735928559];
			if (cornerTop === tableBottom || cornerLeft === tableRight) continue;
			if (done[cornerTop][cornerLeft]) continue;
			if (tableLines[cornerTop][cornerLeft] !== "+") throw new RstParserError(parserState, "TopLeft corner of TableCell is not \"+\"");
			const botRight = scanTopRight(cornerTop, cornerLeft);
			if (!botRight) continue;
			const [cornerBot, cornerRight] = botRight;
			for (let row = cornerTop; row < cornerBot; row++) for (let col = cornerLeft; col < cornerRight; col++) done[row][col] = true;
			corners.push([cornerTop, cornerRight]);
			corners.push([cornerBot, cornerLeft]);
			parsedCells.push({
				topLeft: [cornerTop, cornerLeft],
				bottomRight: [cornerBot, cornerRight],
				contents: parseTableCell(cornerTop, cornerLeft, cornerRight, cornerBot)
			});
		}
		const rowSepCoords = [...new Set(parsedCells.map((cell) => cell.topLeft[0]))].toSorted((a, b) => a - b);
		const getRowSpan = (startRow, endRow) => {
			const start = rowSepCoords.indexOf(startRow);
			const end = rowSepCoords.indexOf(endRow);
			if (end === -1) return rowSepCoords.length - start;
			else return end - start;
		};
		const colSepCoords = [...new Set(parsedCells.map((cell) => cell.topLeft[1]))].toSorted((a, b) => a - b);
		const getColSpan = (startCol, endCol) => {
			const start = colSepCoords.indexOf(startCol);
			const end = colSepCoords.indexOf(endCol);
			if (end === -1) return colSepCoords.length - start;
			else return end - start;
		};
		const headRows = new Array();
		const bodyRows = new Array();
		for (const rowCoord of rowSepCoords) {
			const rowCells = new Array();
			const cellsOnThisRow = parsedCells.filter((cell) => cell.topLeft[0] === rowCoord).toSorted((cellA, cellB) => cellA.topLeft[1] - cellB.topLeft[1]);
			let rowStartLineIdx = startLineIdx;
			let rowEndLineIdx = startLineIdx + 1;
			for (const parsedCell of cellsOnThisRow) {
				const startRow = parsedCell.topLeft[0];
				const startCol = parsedCell.topLeft[1];
				const endRow = parsedCell.bottomRight[0];
				const endCol = parsedCell.bottomRight[1];
				const rowSpan = getRowSpan(startRow, endRow);
				const colSpan = getColSpan(startCol, endCol);
				const cellStartLineIdx = startLineIdx + startRow;
				const cellEndLineIdx = startLineIdx + endRow;
				rowStartLineIdx = Math.max(rowStartLineIdx, cellStartLineIdx);
				rowEndLineIdx = Math.max(rowEndLineIdx, cellEndLineIdx);
				rowCells.push(new RstTableCell(parserState.registrar, {
					startLineIdx: cellStartLineIdx,
					endLineIdx: cellEndLineIdx
				}, parsedCell.contents, rowSpan, colSpan, endCol - startCol));
			}
			const isHeadRow = rowCoord < headSeparatorLocation;
			if (isHeadRow) headRows.push(new RstTableRow(parserState.registrar, {
				startLineIdx: rowStartLineIdx,
				endLineIdx: rowEndLineIdx
			}, rowCells, isHeadRow));
			else bodyRows.push(new RstTableRow(parserState.registrar, {
				startLineIdx: rowStartLineIdx,
				endLineIdx: rowEndLineIdx
			}, rowCells, isHeadRow));
		}
		const endLineIdx = parserState.lineIdx;
		return new RstTable(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, headRows, bodyRows);
	} };
	//#endregion
	//#region src/Parser/NodeParsers/tableSimpleParser.ts
	var simpleTableRe = /^([ ]*)=+([ ]+[=]+)+$/;
	var simpleTableColSpanRe = /^([ ]*)-[ -]*$/;
	var tableSimpleParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		if (!parserState.peekTest(simpleTableRe)) return null;
		const tableLines = new Array();
		tableLines.push(parserState.consume().str.substring(indentSize));
		let numSeparatorMatched = 0;
		while (true) {
			if (!parserState.canConsume()) throw new RstParserError(parserState, "Reached end of input before finding simple table bottom border");
			const isSeparator = parserState.peekTest(simpleTableRe);
			if (isSeparator) numSeparatorMatched++;
			const line = parserState.consume();
			tableLines.push(line.str.substring(indentSize));
			if (numSeparatorMatched === 2) break;
			if (isSeparator && (parserState.peekIsNewLine() || !parserState.canConsume())) break;
		}
		let headSeparatorLocation = -1;
		for (let i = 1; i < tableLines.length - 1; i++) if (simpleTableRe.test(tableLines[i])) {
			headSeparatorLocation = i;
			break;
		}
		const parseColumn = (line, marker) => {
			const columnData = new Array();
			let endCoord = 0;
			while (true) {
				const startCoord = line.indexOf(marker, endCoord);
				endCoord = line.indexOf(" ", startCoord);
				if (startCoord === -1) break;
				if (endCoord === -1) endCoord = line.length;
				columnData.push({
					startCoord,
					endCoord
				});
			}
			return columnData;
		};
		const columnData = parseColumn(tableLines[0], "=");
		const getColSpan = (colStartCoord, colEndCoord) => {
			let startColumnIdx = 0;
			while (startColumnIdx < columnData.length && colStartCoord > columnData[startColumnIdx].startCoord) startColumnIdx++;
			let endColumnIdx;
			if (colEndCoord === void 0) endColumnIdx = columnData.length;
			else {
				endColumnIdx = startColumnIdx + 1;
				while (endColumnIdx < columnData.length && colEndCoord > columnData[endColumnIdx].startCoord) endColumnIdx++;
			}
			return endColumnIdx - startColumnIdx;
		};
		const parseRow = (isHeadRow, rowStartCoord, rowEndCoord) => {
			const lastRowIsHeaderSeparator = simpleTableRe.test(tableLines[rowEndCoord - 1]);
			const lastRowIsColSpanMarker = simpleTableColSpanRe.test(tableLines[rowEndCoord - 1]);
			const rowLines = lastRowIsHeaderSeparator || lastRowIsColSpanMarker ? tableLines.slice(rowStartCoord, rowEndCoord - 1) : tableLines.slice(rowStartCoord, rowEndCoord);
			const rowColumnData = lastRowIsColSpanMarker ? parseColumn(tableLines[rowEndCoord - 1], "-") : columnData;
			const rowCells = Array();
			for (let i = 0; i < rowColumnData.length; i++) {
				const { startCoord, endCoord } = rowColumnData[i];
				const colSpan = i === rowColumnData.length - 1 ? getColSpan(startCoord) : getColSpan(startCoord, endCoord);
				const cellText = i === rowColumnData.length - 1 ? rowLines.map((line) => line.substring(startCoord)).join("\n") : rowLines.map((line) => line.substring(startCoord, endCoord)).join("\n");
				const cellNodes = parserState.parseRstToAst(cellText, startLineIdx + rowStartCoord);
				rowCells.push(new RstTableCell(parserState.registrar, {
					startLineIdx: startLineIdx + rowStartCoord,
					endLineIdx: lastRowIsHeaderSeparator || lastRowIsColSpanMarker ? startLineIdx + rowEndCoord - 1 : startLineIdx + rowEndCoord
				}, cellNodes, 1, colSpan, endCoord - startCoord));
			}
			return new RstTableRow(parserState.registrar, {
				startLineIdx: startLineIdx + rowStartCoord,
				endLineIdx: lastRowIsHeaderSeparator || lastRowIsColSpanMarker ? startLineIdx + rowEndCoord - 1 : startLineIdx + rowEndCoord
			}, rowCells, isHeadRow);
		};
		const headRows = new Array();
		const bodyRows = new Array();
		for (let i = 1; i < tableLines.length - 1; i++) {
			const rowStartCoord = i;
			for (let j = i; j < tableLines.length - 2; j++) {
				if (simpleTableRe.test(tableLines[j + 1]) || simpleTableColSpanRe.test(tableLines[j + 1])) {
					i += 1;
					break;
				}
				if (tableLines[j + 1].substring(columnData[0].startCoord, columnData[0].endCoord).trim().length > 0) break;
				i += 1;
			}
			const rowEndCoord = i + 1;
			const isHeadRow = rowStartCoord < headSeparatorLocation;
			const row = parseRow(isHeadRow, rowStartCoord, rowEndCoord);
			if (isHeadRow) headRows.push(row);
			else bodyRows.push(row);
		}
		const endLineIdx = parserState.lineIdx;
		return new RstTable(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, headRows, bodyRows);
	} };
	//#endregion
	//#region src/Parser/NodeParsers/bulletListParser.ts
	var bulletListItemRe = /^[ ]*(?<bulletAndSpace>(?<bullet>[*+-])[ ]+)(?<firstLineText>.+)$/;
	var bulletListParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		const listItems = new Array();
		while (true) {
			parserState.consumeAllNewLines();
			const listItem = parseListItem$3(parserState, indentSize);
			if (!listItem) break;
			listItems.push(listItem);
		}
		if (listItems.length === 0) return null;
		const endLineIdx = parserState.lineIdx;
		return new RstBulletList(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, listItems);
	} };
	function parseListItem$3(parserState, indentSize) {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(bulletListItemRe);
		if (!firstLineMatches) return null;
		const bulletValue = firstLineMatches.groups?.bullet ?? "";
		const bulletIndentSize = indentSize + (firstLineMatches.groups?.bulletAndSpace ?? "").length;
		if (parserState.peekIsContent(1) && !parserState.peekTest(bulletListItemRe, 1) && !parserState.peekIsAtleastIndented(bulletIndentSize, 1)) return null;
		parserState.consume();
		const firstLineText = firstLineMatches.groups?.firstLineText ?? "";
		const initContent = parserState.parseInitContent(bulletIndentSize, firstLineText, startLineIdx);
		const listItemChildren = parserState.parseBodyNodes(bulletIndentSize, "BulletListItem", initContent);
		const endLineIdx = parserState.lineIdx;
		return new RstBulletListItem(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, listItemChildren, bulletValue);
	}
	//#endregion
	//#region src/Parser/NodeParsers/definitionListParser.ts
	var definitionListItemRe = /^[ ]*(?!\.\.)(?<lineText>.+)$/;
	var definitionListParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		const listItems = new Array();
		while (true) {
			parserState.consumeAllNewLines();
			const listItem = parseListItem$2(parserState, indentSize);
			if (!listItem) break;
			listItems.push(listItem);
		}
		if (listItems.length === 0) return null;
		const endLineIdx = parserState.lineIdx;
		return new RstDefinitionList(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, listItems);
	} };
	function parseListItem$2(parserState, indentSize) {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		if (!parserState.peekTest(definitionListItemRe) || !parserState.peekIsIndented(indentSize + parserState.opts.inputIndentSize, 1)) return null;
		const termMatches = parserState.peekTest(definitionListItemRe);
		if (!termMatches) return null;
		parserState.consume();
		const lineText = termMatches.groups?.lineText ?? "";
		const termSrc = {
			startLineIdx,
			endLineIdx: startLineIdx + 1
		};
		const termAndClassifiers = parserState.parseInlineNodesWithDelimiter(lineText, termSrc, " : ");
		const term = termAndClassifiers[0];
		const classifiers = termAndClassifiers.slice(1);
		const definitionBodyNodes = parserState.parseBodyNodes(indentSize + parserState.opts.inputIndentSize, "DefinitionListItem");
		const endLineIdx = parserState.lineIdx;
		return new RstDefinitionListItem(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, term, classifiers, definitionBodyNodes);
	}
	//#endregion
	//#region src/Parser/NodeParsers/enumeratedListParser.ts
	var enumeratedListItemRe = new RegExp("^[ ]*(?<bulletAndSpace>\\(?(?<bullet>[0-9]+|[A-Za-z]|#|" + romanUpperRe.source + "|" + romanLowerRe.source + ")[)\\.][ ]+)(?<firstLineText>.+)$");
	var enumeratedListParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		const listItems = new Array();
		while (true) {
			parserState.consumeAllNewLines();
			const prevBulletValue = listItems.at(-1)?.bullet;
			const listItem = parseListItem$1(parserState, indentSize, prevBulletValue);
			if (!listItem) break;
			listItems.push(listItem);
		}
		if (listItems.length === 0) return null;
		const listType = getEnumeratedListType(listItems[0].bullet);
		if (listType === null) return null;
		const endLineIdx = parserState.lineIdx;
		return new RstEnumeratedList(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, listItems, listType);
	} };
	function parseListItem$1(parserState, indentSize, prevBulletValue) {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(enumeratedListItemRe);
		if (!firstLineMatches) return null;
		const bulletValue = firstLineMatches.groups?.bullet ?? "";
		const bulletIndentSize = indentSize + (firstLineMatches.groups?.bulletAndSpace ?? "").length;
		if (parserState.peekIsContent(1) && !parserState.peekTest(enumeratedListItemRe, 1) && !parserState.peekIsAtleastIndented(bulletIndentSize, 1)) return null;
		if (!isSequentialBullet(bulletValue, prevBulletValue)) return null;
		parserState.consume();
		const firstLineText = firstLineMatches.groups?.firstLineText ?? "";
		const initContent = parserState.parseInitContent(bulletIndentSize, firstLineText, startLineIdx);
		const listItemChildren = parserState.parseBodyNodes(bulletIndentSize, "BulletListItem", initContent);
		const endLineIdx = parserState.lineIdx;
		return new RstBulletListItem(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, listItemChildren, bulletValue);
	}
	//#endregion
	//#region src/Parser/NodeParsers/optionListParser.ts
	var optionListItemOptionArgRe = /[a-zA-Z][a-zA-Z0-9_-]*|<.+>/;
	var optionListItemOptionRe = new RegExp(`(?<=(?:^|, ))((-[a-zA-Z0-9])(?:( )(${optionListItemOptionArgRe.source}))?|(--[a-zA-Z][a-zA-Z-]*)(?:( |=)(${optionListItemOptionArgRe.source}))?|(\\/[A-Z]))`);
	var optionListItemRe = new RegExp("^[ ]*" + optionListItemOptionRe.source + ".*$");
	var optionListParser = { parse: (parserState, indentSize) => {
		const startLineIdx = parserState.lineIdx;
		const listItems = new Array();
		while (true) {
			parserState.consumeAllNewLines();
			const listItem = parseListItem(parserState, indentSize);
			if (!listItem) break;
			listItems.push(listItem);
		}
		if (listItems.length === 0) return null;
		const endLineIdx = parserState.lineIdx;
		return new RstOptionList(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, listItems);
	} };
	function parseListItem(parserState, indentSize) {
		const startLineIdx = parserState.lineIdx;
		if (!parserState.peekIsIndented(indentSize)) return null;
		const firstLineMatches = parserState.peekTest(optionListItemRe);
		if (!firstLineMatches) return null;
		parserState.consume();
		const options = new Array();
		const optionReWithState = new RegExp(optionListItemOptionRe, "g");
		const optionMatches = firstLineMatches[0].matchAll(optionReWithState);
		let parsedStrIdx = 0;
		for (const optionMatch of optionMatches) {
			parsedStrIdx = (optionMatch.index ?? 0) + optionMatch[0].length;
			options.push({
				name: optionMatch[2] ?? optionMatch[5] ?? optionMatch[8],
				delimiter: optionMatch[3] ?? optionMatch[6],
				rawArgName: optionMatch[4] ?? optionMatch[7]
			});
		}
		const nextNonWhitespaceIdx = firstLineMatches[0].substring(parsedStrIdx).search(/\S/);
		const descStartIdx = parsedStrIdx + Math.max(nextNonWhitespaceIdx, 0);
		const firstLineText = firstLineMatches[0].substring(descStartIdx);
		const bodyIndentSize = parserState.peekNestedIndentSize(indentSize);
		const initContent = parserState.parseInitContent(bodyIndentSize, firstLineText, startLineIdx);
		const listItemChildren = parserState.parseBodyNodes(bodyIndentSize, "OptionListItem", initContent);
		const endLineIdx = parserState.lineIdx;
		return new RstOptionListItem(parserState.registrar, {
			startLineIdx,
			endLineIdx
		}, listItemChildren, options);
	}
	//#endregion
	//#region src/Generator/NodeGenerators/paragraphGenerators.ts
	var paragraphGenerators = createNodeGenerators("Paragraph", (generatorState, node) => {
		const outputText = node.getOutputText(generatorState);
		if (outputText === null) {
			generatorState.writeLineHtmlComment(node.textContent);
			return;
		}
		generatorState.writeLineHtmlTag("p", node, () => {
			generatorState.writeLine(outputText);
		});
	}, (generatorState, node) => {
		const outputText = node.getOutputText(generatorState);
		if (outputText === null) {
			generatorState.writeLineMdComment(node.textContent);
			return;
		}
		generatorState.writeLine(outputText);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/blockquoteGenerators.ts
	var blockquoteGenerators = createNodeGenerators("Blockquote", (generatorState, node) => {
		generatorState.writeLineHtmlTag("blockquote", node, () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		generatorState.usePrefix({ val: "> " }, () => {
			generatorState.visitNodes(node.children);
		});
	});
	var blockquoteAttributonGenerators = createNodeGenerators("BlockquoteAttribution", (generatorState, node) => {
		generatorState.writeLineHtmlTag("footer", node, () => {
			generatorState.writeLineHtmlTag("cite", node, () => {
				generatorState.writeLineVisitor(() => {
					if (generatorState.opts.enableBlockQuoteAttributionDash) generatorState.writeText("&mdash; ");
					generatorState.visitNodes(node.children);
				});
			});
		});
	}, (generatorState, node) => {
		generatorState.writeLineVisitor(() => {
			if (generatorState.opts.enableBlockQuoteAttributionDash) generatorState.writeText("--- ");
			generatorState.visitNodes(node.children);
		});
	});
	//#endregion
	//#region src/Generator/NodeGenerators/bulletListGenerators.ts
	var bulletListGenerators = createNodeGenerators("BulletList", (generatorState, node) => {
		generatorState.writeLineHtmlTag("ul", node, () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		generatorState.visitNodes(node.children);
	});
	var bulletListItemGenerators = createNodeGenerators("BulletListItem", (generatorState, node) => {
		const attrs = new HtmlAttributeStore();
		if (node.parent instanceof RstEnumeratedList && node.isFirstChild() && !node.isEnumeratedListFirstValue()) attrs.set("value", node.getEnumeratedListValue(generatorState).toString());
		generatorState.writeLineHtmlTagWithAttr("li", node, attrs, () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		const bullet = node.parent instanceof RstEnumeratedList ? `${node.getEnumeratedListValue(generatorState)}. ` : `${node.bullet} `;
		const bulletWhitespace = " ".repeat(bullet.length);
		generatorState.usePrefix({
			val: bullet,
			replacementAfterOnce: bulletWhitespace
		}, () => {
			generatorState.visitNodes(node.children);
		});
	});
	//#endregion
	//#region src/Generator/NodeGenerators/citationDefGenerators.ts
	var citationDefGroupGenerators = createNodeGenerators("CitationDefGroup", (generatorState, node) => {
		generatorState.writeLineHtmlTagWithAttr("dl", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.citationDefGroup }), () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		generatorState.visitNodes(node.children);
	});
	var citationDefGenerators = createNodeGenerators("CitationDef", (generatorState, node) => {
		const backlinks = generatorState.resolveCitationDefBacklinks(node);
		generatorState.writeLineHtmlTag("dt", node, () => {
			generatorState.writeLineHtmlTagWithAttr("span", null, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.citationDef }), () => {
				generatorState.writeLine(node.label);
				if (backlinks.length > 0) generatorState.writeLineHtmlTagWithAttr("span", null, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.citationDefBacklinks }), () => {
					for (const [idx, backlink] of backlinks.entries()) generatorState.writeLine(`<a href="${backlink}">[${idx + 1}]</a>`);
				});
			});
		});
		generatorState.writeLineHtmlTag("dd", null, () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		generatorState.writeLine(`[^${node.nthOfType}]:`);
		generatorState.useIndent(() => {
			generatorState.visitNodes(node.children);
		});
	});
	//#endregion
	//#region src/Generator/NodeGenerators/commentGenerators.ts
	var commentGenerators = createNodeGenerators("Comment", (generatorState, node) => {
		generatorState.writeLineHtmlComment(sanitizeHtml(node.textContent));
	}, (generatorState, node) => {
		generatorState.writeLineMdComment(sanitizeHtml(node.textContent));
	});
	//#endregion
	//#region src/Generator/NodeGenerators/definitionListGenerators.ts
	var definitionListGenerators = createNodeGenerators("DefinitionList", (generatorState, node) => {
		generatorState.writeLineHtmlTag("dl", node, () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		generatorState.visitNodes(node.children);
	});
	var definitionListItemGenerators = createNodeGenerators("DefinitionListItem", (generatorState, node) => {
		generatorState.writeLineHtmlTag("dt", node, () => {
			generatorState.writeLineVisitor(() => {
				for (const textNode of node.term) generatorState.visitNode(textNode);
				for (const classifier of node.classifiers) {
					generatorState.writeText(" ");
					generatorState.writeText(`<span class="${generatorState.opts.htmlClass.definitionListItemClassifier}">`);
					for (const textNode of classifier) generatorState.visitNode(textNode);
					generatorState.writeText("</span>");
				}
			});
		});
		generatorState.writeLineHtmlTag("dd", node, () => {
			generatorState.visitNodes(node.definition);
		});
	}, (generatorState, node) => {
		generatorState.writeLineVisitor(() => {
			generatorState.writeText("**");
			for (const textNode of node.term) generatorState.visitNode(textNode);
			for (const classifier of node.classifiers) {
				generatorState.writeText(" ");
				generatorState.writeText("*");
				for (const textNode of classifier) generatorState.visitNode(textNode);
				generatorState.writeText("*");
			}
			generatorState.writeText("**");
		});
		generatorState.writeLine();
		generatorState.visitNodes(node.definition);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/docTestBlockGenerators.ts
	var docTestBlockGenerators = createNodeGenerators("DoctestBlock", (generatorState, node) => {
		generatorState.writeLineHtmlTagWithAttr("div", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.docTestBlock }), () => {
			renderCodeBlockHtml(generatorState, "python", node.rawTextContent, node);
		});
	}, (generatorState, node) => {
		renderCodeBlockMd(generatorState, "python", node.rawTextContent);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/documentGenerators.ts
	var documentGenerators = createNodeGenerators("Document", (generatorState, node) => {
		if (node.docMeta) {
			generatorState.writeLineHtmlComment(node.docMeta.toMapString());
			generatorState.writeLine();
		}
		generatorState.visitNodes(node.children);
	}, (generatorState, node) => {
		if (node.docMeta) {
			generatorState.writeLineMdComment(node.docMeta.toMapString());
			generatorState.writeLine();
		}
		generatorState.visitNodes(node.children);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/enumeratedListGenerators.ts
	var enumeratedListGenerators = createNodeGenerators("EnumeratedList", (generatorState, node) => {
		const attrs = new HtmlAttributeStore();
		switch (node.listType) {
			case "AlphabetUpper":
				attrs.set("type", "A");
				break;
			case "AlphabetLower":
				attrs.set("type", "a");
				break;
			case "RomanUpper":
				attrs.set("type", "I");
				break;
			case "RomanLower":
				attrs.set("type", "i");
				break;
		}
		generatorState.writeLineHtmlTagWithAttr("ol", node, attrs, () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		generatorState.visitNodes(node.children);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/fieldListGenerators.ts
	var fieldListGenerators = createNodeGenerators("FieldList", (generatorState, node) => {
		generatorState.writeLineHtmlTagWithAttr("dl", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.fieldList }), () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		generatorState.visitNodes(node.children);
	});
	var fieldListItemGenerators = createNodeGenerators("FieldListItem", (generatorState, node) => {
		const attr = new HtmlAttributeStore({ class: normalizeSimpleName(node.name.map((nameNode) => nameNode.textContent).join("")) });
		generatorState.writeLineHtmlTagWithAttr("dt", node, attr, () => {
			generatorState.writeLineVisitor(() => {
				generatorState.visitNodes(node.name);
			});
		});
		generatorState.writeLineHtmlTagWithAttr("dd", node, attr, () => {
			generatorState.visitNodes(node.body);
		});
	}, (generatorState, node) => {
		generatorState.writeLineVisitor(() => {
			generatorState.writeText("**");
			for (const textNode of node.name) generatorState.visitNode(textNode);
			generatorState.writeText("**");
		});
		generatorState.writeLine();
		generatorState.visitNodes(node.body);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/footnoteDefGenerators.ts
	var footnoteDefGroupGenerators = createNodeGenerators("FootnoteDefGroup", (generatorState, node) => {
		generatorState.writeLineHtmlTagWithAttr("dl", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.footnoteDefGroup }), () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		generatorState.visitNodes(node.children);
	});
	var footnoteDefGenerators = createNodeGenerators("FootnoteDef", (generatorState, node) => {
		const label = generatorState.resolveFootnoteDefLabel(node);
		const backlinks = generatorState.resolveFootnoteDefBacklinks(node);
		generatorState.writeLineHtmlTag("dt", node, () => {
			generatorState.writeLineHtmlTagWithAttr("span", null, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.footnoteDef }), () => {
				generatorState.writeLine(label);
				if (backlinks.length > 0) generatorState.writeLineHtmlTagWithAttr("span", null, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.footnoteDefBacklinks }), () => {
					for (const [idx, backlink] of backlinks.entries()) generatorState.writeLine(`<a href="${backlink}">[${idx + 1}]</a>`);
				});
			});
		});
		generatorState.writeLineHtmlTag("dd", null, () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		const label = generatorState.resolveFootnoteDefLabel(node);
		generatorState.writeLine(`[^${label}]:`);
		generatorState.useIndent(() => {
			generatorState.visitNodes(node.children);
		});
	});
	//#endregion
	//#region src/Generator/NodeGenerators/hyperlinkRefGenerators.ts
	var hyperlinkRefGenerators = createNodeGenerators("HyperlinkRef", (generatorState, node) => {
		const url = generatorState.resolveHyperlinkRefToUrl(node);
		generatorState.writeTextWithLinePrefix(`<a href="${url}">${sanitizeHtml(node.label)}</a>`);
	}, (generatorState, node) => {
		const url = generatorState.resolveHyperlinkRefToUrl(node);
		generatorState.writeTextWithLinePrefix(`[${sanitizeHtml(node.label)}](${url})`);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/hyperlinkTargetGenerators.ts
	var hyperlinkTargetGenerators = createNodeGenerators("HyperlinkTarget", (generatorState, node) => {
		const resolvedUrl = generatorState.resolveNodeToUrl(node);
		generatorState.writeLineHtmlComment(`${node.toShortString()} resolvedUrl:"${resolvedUrl}"`);
	}, (generatorState, node) => {
		const resolvedUrl = generatorState.resolveNodeToUrl(node);
		generatorState.writeLineMdComment(`${node.toShortString()} resolvedUrl:"${resolvedUrl}"`);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/inlineInternalTargetGenerators.ts
	var inlineInternalTargetGenerators = createNodeGenerators("InlineInternalTarget", (generatorState, node) => {
		const htmlId = generatorState.htmlAttrResolver.getNodeHtmlId(node);
		generatorState.writeTextWithLinePrefix(`<span class="${generatorState.opts.htmlClass.inlineInternalTarget}" id="${htmlId}">${sanitizeHtml(node.textContent)}</span>`);
	}, (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(sanitizeHtml(node.textContent));
	});
	//#endregion
	//#region src/Generator/NodeGenerators/lineBlockGenerators.ts
	var lineBlockGenerators = createNodeGenerators("LineBlock", (generatorState, node) => {
		generatorState.writeLineHtmlTagWithAttr("div", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.lineBlock }), () => {
			generatorState.useNoLineBreaksBetweenBlocks(() => {
				generatorState.visitNodes(node.children);
			});
		});
	}, (generatorState, node) => {
		generatorState.usePrefix({ val: "> " }, () => {
			generatorState.visitNodes(node.children);
		});
	});
	var lineBlockLineGenerators = createNodeGenerators("LineBlockLine", (generatorState, node) => {
		const attrs = new HtmlAttributeStore({ class: generatorState.opts.htmlClass.lineBlockLine });
		generatorState.writeLineHtmlTagWithAttrInSameLine("div", node, attrs, () => {
			if (node.children.length > 0) generatorState.visitNodes(node.children);
			else generatorState.writeText("<br />");
		});
	}, (generatorState, node) => {
		generatorState.writeLineVisitor(() => {
			if (node.children.length > 0) generatorState.visitNodes(node.children);
			else generatorState.writeText("<br />");
		});
	});
	//#endregion
	//#region src/Generator/NodeGenerators/literalBlockGenerators.ts
	var literalBlockGenerators = createNodeGenerators("LiteralBlock", (generatorState, node) => {
		generatorState.writeLineHtmlTagWithAttr("div", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.literalBlock }), () => {
			const language = generatorState.opts.defaultLiteralBlockLanguage;
			renderCodeBlockHtml(generatorState, language, node.rawTextContent, node);
		});
	}, (generatorState, node) => {
		const language = generatorState.opts.defaultLiteralBlockLanguage;
		renderCodeBlockMd(generatorState, language, node.rawTextContent);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/optionListGenerators.ts
	var optionListGenerators = createNodeGenerators("OptionList", (generatorState, node) => {
		generatorState.writeLineHtmlTagWithAttr("dl", node, new HtmlAttributeStore({ class: generatorState.opts.htmlClass.optionList }), () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		generatorState.visitNodes(node.children);
	});
	var optionListItemGenerators = createNodeGenerators("OptionListItem", (generatorState, node) => {
		generatorState.writeLineHtmlTag("dt", node, () => {
			generatorState.writeLineVisitor(() => {
				generatorState.writeText("<kbd>");
				for (const [idx, option] of node.options.entries()) {
					if (idx > 0) generatorState.writeText(", ");
					generatorState.writeText(`<span class="${generatorState.opts.htmlClass.optionListItemOption}">`);
					generatorState.writeText(sanitizeHtml(option.name));
					if (option.rawArgName && option.delimiter) {
						generatorState.writeText(option.delimiter);
						generatorState.writeText(`<var>${sanitizeHtml(option.rawArgName)}</var>`);
					}
					generatorState.writeText("</span>");
				}
				generatorState.writeText("</kbd>");
			});
		});
		generatorState.writeLineHtmlTag("dd", node, () => {
			generatorState.visitNodes(node.children);
		});
	}, (generatorState, node) => {
		generatorState.writeLineVisitor(() => {
			generatorState.writeText("`");
			for (const [idx, option] of node.options.entries()) {
				if (idx > 0) generatorState.writeText(", ");
				generatorState.writeText(option.name);
				if (option.rawArgName && option.delimiter) {
					generatorState.writeText(option.delimiter);
					generatorState.writeText(option.rawArgName);
				}
			}
			generatorState.writeText("`");
		});
		generatorState.writeLine();
		generatorState.visitNodes(node.children);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/sectionGenerators.ts
	var sectionGenerators = createNodeGenerators("Section", (generatorState, node) => {
		generatorState.writeLineHtmlTag(`h${node.level}`, node, () => {
			generatorState.writeLineVisitor(() => {
				generatorState.visitNodes(node.children);
			});
		});
	}, (generatorState, node) => {
		const htmlId = generatorState.htmlAttrResolver.getNodeHtmlId(node);
		generatorState.writeLineVisitor(() => {
			generatorState.writeText("#".repeat(node.level));
			generatorState.writeText(" ");
			generatorState.visitNodes(node.children);
			generatorState.writeText(` {#${htmlId}}`);
		});
	});
	//#endregion
	//#region src/Generator/NodeGenerators/substitutionDefGenerators.ts
	var substitutionDefGenerators = createNodeGenerators("SubstitutionDef", (generatorState, node) => {
		const replacementText = generatorState.getChildrenText(() => {
			generatorState.writeLine(node.toShortString());
			generatorState.useNoCommentMarkup(() => {
				generatorState.useNoLineBreaksBetweenBlocks(() => {
					generatorState.visitNodes(node.children);
				});
			});
		});
		generatorState.writeLineHtmlComment(replacementText);
	}, (generatorState, node) => {
		const replacementText = generatorState.getChildrenText(() => {
			generatorState.writeLine(node.toShortString());
			generatorState.useNoCommentMarkup(() => {
				generatorState.useNoLineBreaksBetweenBlocks(() => {
					generatorState.visitNodes(node.children);
				});
			});
		});
		generatorState.writeLineMdComment(replacementText);
	});
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/constants.js
	/**
	* @constant
	* @name daysInYear
	* @summary Days in 1 year.
	*
	* @description
	* How many days in a year.
	*
	* One years equals 365.2425 days according to the formula:
	*
	* > Leap year occurs every 4 years, except for years that are divisible by 100 and not divisible by 400.
	* > 1 mean year = (365+1/4-1/100+1/400) days = 365.2425 days
	*/
	var daysInYear = 365.2425;
	Math.pow(10, 8) * 24 * 60 * 60 * 1e3;
	/**
	* @constant
	* @name millisecondsInWeek
	* @summary Milliseconds in 1 week.
	*/
	var millisecondsInWeek = 6048e5;
	/**
	* @constant
	* @name millisecondsInDay
	* @summary Milliseconds in 1 day.
	*/
	var millisecondsInDay = 864e5;
	/**
	* @constant
	* @name secondsInDay
	* @summary Seconds in 1 day.
	*/
	var secondsInDay = 3600 * 24;
	secondsInDay * 7;
	secondsInDay * daysInYear / 12 * 3;
	/**
	* @constant
	* @name constructFromSymbol
	* @summary Symbol enabling Date extensions to inherit properties from the reference date.
	*
	* The symbol is used to enable the `constructFrom` function to construct a date
	* using a reference date and a value. It allows to transfer extra properties
	* from the reference date to the new date. It's useful for extensions like
	* [`TZDate`](https://github.com/date-fns/tz) that accept a time zone as
	* a constructor argument.
	*/
	var constructFromSymbol = Symbol.for("constructDateFrom");
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/constructFrom.js
	/**
	* @name constructFrom
	* @category Generic Helpers
	* @summary Constructs a date using the reference date and the value
	*
	* @description
	* The function constructs a new date using the constructor from the reference
	* date and the given value. It helps to build generic functions that accept
	* date extensions.
	*
	* It defaults to `Date` if the passed reference date is a number or a string.
	*
	* Starting from v3.7.0, it allows to construct a date using `[Symbol.for("constructDateFrom")]`
	* enabling to transfer extra properties from the reference date to the new date.
	* It's useful for extensions like [`TZDate`](https://github.com/date-fns/tz)
	* that accept a time zone as a constructor argument.
	*
	* @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
	*
	* @param date - The reference date to take constructor from
	* @param value - The value to create the date
	*
	* @returns Date initialized using the given date and value
	*
	* @example
	* import { constructFrom } from "./constructFrom/date-fns";
	*
	* // A function that clones a date preserving the original type
	* function cloneDate<DateType extends Date>(date: DateType): DateType {
	*   return constructFrom(
	*     date, // Use constructor from the given date
	*     date.getTime() // Use the date value to create a new date
	*   );
	* }
	*/
	function constructFrom(date, value) {
		if (typeof date === "function") return date(value);
		if (date && typeof date === "object" && constructFromSymbol in date) return date[constructFromSymbol](value);
		if (date instanceof Date) return new date.constructor(value);
		return new Date(value);
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/toDate.js
	/**
	* @name toDate
	* @category Common Helpers
	* @summary Convert the given argument to an instance of Date.
	*
	* @description
	* Convert the given argument to an instance of Date.
	*
	* If the argument is an instance of Date, the function returns its clone.
	*
	* If the argument is a number, it is treated as a timestamp.
	*
	* If the argument is none of the above, the function returns Invalid Date.
	*
	* Starting from v3.7.0, it clones a date using `[Symbol.for("constructDateFrom")]`
	* enabling to transfer extra properties from the reference date to the new date.
	* It's useful for extensions like [`TZDate`](https://github.com/date-fns/tz)
	* that accept a time zone as a constructor argument.
	*
	* **Note**: *all* Date arguments passed to any *date-fns* function is processed by `toDate`.
	*
	* @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
	* @typeParam ResultDate - The result `Date` type, it is the type returned from the context function if it is passed, or inferred from the arguments.
	*
	* @param argument - The value to convert
	*
	* @returns The parsed date in the local time zone
	*
	* @example
	* // Clone the date:
	* const result = toDate(new Date(2014, 1, 11, 11, 30, 30))
	* //=> Tue Feb 11 2014 11:30:30
	*
	* @example
	* // Convert the timestamp to date:
	* const result = toDate(1392098430000)
	* //=> Tue Feb 11 2014 11:30:30
	*/
	function toDate(argument, context) {
		return constructFrom(context || argument, argument);
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/_lib/defaultOptions.js
	var defaultOptions = {};
	function getDefaultOptions() {
		return defaultOptions;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/startOfWeek.js
	/**
	* The {@link startOfWeek} function options.
	*/
	/**
	* @name startOfWeek
	* @category Week Helpers
	* @summary Return the start of a week for the given date.
	*
	* @description
	* Return the start of a week for the given date.
	* The result will be in the local timezone.
	*
	* @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
	* @typeParam ResultDate - The result `Date` type, it is the type returned from the context function if it is passed, or inferred from the arguments.
	*
	* @param date - The original date
	* @param options - An object with options
	*
	* @returns The start of a week
	*
	* @example
	* // The start of a week for 2 September 2014 11:55:00:
	* const result = startOfWeek(new Date(2014, 8, 2, 11, 55, 0))
	* //=> Sun Aug 31 2014 00:00:00
	*
	* @example
	* // If the week starts on Monday, the start of the week for 2 September 2014 11:55:00:
	* const result = startOfWeek(new Date(2014, 8, 2, 11, 55, 0), { weekStartsOn: 1 })
	* //=> Mon Sep 01 2014 00:00:00
	*/
	function startOfWeek(date, options) {
		const defaultOptions = getDefaultOptions();
		const weekStartsOn = options?.weekStartsOn ?? options?.locale?.options?.weekStartsOn ?? defaultOptions.weekStartsOn ?? defaultOptions.locale?.options?.weekStartsOn ?? 0;
		const _date = toDate(date, options?.in);
		const day = _date.getDay();
		const diff = (day < weekStartsOn ? 7 : 0) + day - weekStartsOn;
		_date.setDate(_date.getDate() - diff);
		_date.setHours(0, 0, 0, 0);
		return _date;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/startOfISOWeek.js
	/**
	* The {@link startOfISOWeek} function options.
	*/
	/**
	* @name startOfISOWeek
	* @category ISO Week Helpers
	* @summary Return the start of an ISO week for the given date.
	*
	* @description
	* Return the start of an ISO week for the given date.
	* The result will be in the local timezone.
	*
	* ISO week-numbering year: http://en.wikipedia.org/wiki/ISO_week_date
	*
	* @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
	* @typeParam ResultDate - The result `Date` type, it is the type returned from the context function if it is passed, or inferred from the arguments.
	*
	* @param date - The original date
	* @param options - An object with options
	*
	* @returns The start of an ISO week
	*
	* @example
	* // The start of an ISO week for 2 September 2014 11:55:00:
	* const result = startOfISOWeek(new Date(2014, 8, 2, 11, 55, 0))
	* //=> Mon Sep 01 2014 00:00:00
	*/
	function startOfISOWeek(date, options) {
		return startOfWeek(date, {
			...options,
			weekStartsOn: 1
		});
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/getISOWeekYear.js
	/**
	* The {@link getISOWeekYear} function options.
	*/
	/**
	* @name getISOWeekYear
	* @category ISO Week-Numbering Year Helpers
	* @summary Get the ISO week-numbering year of the given date.
	*
	* @description
	* Get the ISO week-numbering year of the given date,
	* which always starts 3 days before the year's first Thursday.
	*
	* ISO week-numbering year: http://en.wikipedia.org/wiki/ISO_week_date
	*
	* @param date - The given date
	*
	* @returns The ISO week-numbering year
	*
	* @example
	* // Which ISO-week numbering year is 2 January 2005?
	* const result = getISOWeekYear(new Date(2005, 0, 2))
	* //=> 2004
	*/
	function getISOWeekYear(date, options) {
		const _date = toDate(date, options?.in);
		const year = _date.getFullYear();
		const fourthOfJanuaryOfNextYear = constructFrom(_date, 0);
		fourthOfJanuaryOfNextYear.setFullYear(year + 1, 0, 4);
		fourthOfJanuaryOfNextYear.setHours(0, 0, 0, 0);
		const startOfNextYear = startOfISOWeek(fourthOfJanuaryOfNextYear);
		const fourthOfJanuaryOfThisYear = constructFrom(_date, 0);
		fourthOfJanuaryOfThisYear.setFullYear(year, 0, 4);
		fourthOfJanuaryOfThisYear.setHours(0, 0, 0, 0);
		const startOfThisYear = startOfISOWeek(fourthOfJanuaryOfThisYear);
		if (_date.getTime() >= startOfNextYear.getTime()) return year + 1;
		else if (_date.getTime() >= startOfThisYear.getTime()) return year;
		else return year - 1;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/_lib/getTimezoneOffsetInMilliseconds.js
	/**
	* Google Chrome as of 67.0.3396.87 introduced timezones with offset that includes seconds.
	* They usually appear for dates that denote time before the timezones were introduced
	* (e.g. for 'Europe/Prague' timezone the offset is GMT+00:57:44 before 1 October 1891
	* and GMT+01:00:00 after that date)
	*
	* Date#getTimezoneOffset returns the offset in minutes and would return 57 for the example above,
	* which would lead to incorrect calculations.
	*
	* This function returns the timezone offset in milliseconds that takes seconds in account.
	*/
	function getTimezoneOffsetInMilliseconds(date) {
		const _date = toDate(date);
		const utcDate = new Date(Date.UTC(_date.getFullYear(), _date.getMonth(), _date.getDate(), _date.getHours(), _date.getMinutes(), _date.getSeconds(), _date.getMilliseconds()));
		utcDate.setUTCFullYear(_date.getFullYear());
		return +date - +utcDate;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/_lib/normalizeDates.js
	function normalizeDates(context, ...dates) {
		const normalize = constructFrom.bind(null, context || dates.find((date) => typeof date === "object"));
		return dates.map(normalize);
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/startOfDay.js
	/**
	* The {@link startOfDay} function options.
	*/
	/**
	* @name startOfDay
	* @category Day Helpers
	* @summary Return the start of a day for the given date.
	*
	* @description
	* Return the start of a day for the given date.
	* The result will be in the local timezone.
	*
	* @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
	* @typeParam ResultDate - The result `Date` type, it is the type returned from the context function if it is passed, or inferred from the arguments.
	*
	* @param date - The original date
	* @param options - The options
	*
	* @returns The start of a day
	*
	* @example
	* // The start of a day for 2 September 2014 11:55:00:
	* const result = startOfDay(new Date(2014, 8, 2, 11, 55, 0))
	* //=> Tue Sep 02 2014 00:00:00
	*/
	function startOfDay(date, options) {
		const _date = toDate(date, options?.in);
		_date.setHours(0, 0, 0, 0);
		return _date;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/differenceInCalendarDays.js
	/**
	* The {@link differenceInCalendarDays} function options.
	*/
	/**
	* @name differenceInCalendarDays
	* @category Day Helpers
	* @summary Get the number of calendar days between the given dates.
	*
	* @description
	* Get the number of calendar days between the given dates. This means that the times are removed
	* from the dates and then the difference in days is calculated.
	*
	* @param laterDate - The later date
	* @param earlierDate - The earlier date
	* @param options - The options object
	*
	* @returns The number of calendar days
	*
	* @example
	* // How many calendar days are between
	* // 2 July 2011 23:00:00 and 2 July 2012 00:00:00?
	* const result = differenceInCalendarDays(
	*   new Date(2012, 6, 2, 0, 0),
	*   new Date(2011, 6, 2, 23, 0)
	* )
	* //=> 366
	* // How many calendar days are between
	* // 2 July 2011 23:59:00 and 3 July 2011 00:01:00?
	* const result = differenceInCalendarDays(
	*   new Date(2011, 6, 3, 0, 1),
	*   new Date(2011, 6, 2, 23, 59)
	* )
	* //=> 1
	*/
	function differenceInCalendarDays(laterDate, earlierDate, options) {
		const [laterDate_, earlierDate_] = normalizeDates(options?.in, laterDate, earlierDate);
		const laterStartOfDay = startOfDay(laterDate_);
		const earlierStartOfDay = startOfDay(earlierDate_);
		const laterTimestamp = +laterStartOfDay - getTimezoneOffsetInMilliseconds(laterStartOfDay);
		const earlierTimestamp = +earlierStartOfDay - getTimezoneOffsetInMilliseconds(earlierStartOfDay);
		return Math.round((laterTimestamp - earlierTimestamp) / millisecondsInDay);
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/startOfISOWeekYear.js
	/**
	* The {@link startOfISOWeekYear} function options.
	*/
	/**
	* @name startOfISOWeekYear
	* @category ISO Week-Numbering Year Helpers
	* @summary Return the start of an ISO week-numbering year for the given date.
	*
	* @description
	* Return the start of an ISO week-numbering year,
	* which always starts 3 days before the year's first Thursday.
	* The result will be in the local timezone.
	*
	* ISO week-numbering year: http://en.wikipedia.org/wiki/ISO_week_date
	*
	* @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
	* @typeParam ResultDate - The result `Date` type, it is the type returned from the context function if it is passed, or inferred from the arguments.
	*
	* @param date - The original date
	* @param options - An object with options
	*
	* @returns The start of an ISO week-numbering year
	*
	* @example
	* // The start of an ISO week-numbering year for 2 July 2005:
	* const result = startOfISOWeekYear(new Date(2005, 6, 2))
	* //=> Mon Jan 03 2005 00:00:00
	*/
	function startOfISOWeekYear(date, options) {
		const year = getISOWeekYear(date, options);
		const fourthOfJanuary = constructFrom(options?.in || date, 0);
		fourthOfJanuary.setFullYear(year, 0, 4);
		fourthOfJanuary.setHours(0, 0, 0, 0);
		return startOfISOWeek(fourthOfJanuary);
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/isDate.js
	/**
	* @name isDate
	* @category Common Helpers
	* @summary Is the given value a date?
	*
	* @description
	* Returns true if the given value is an instance of Date. The function works for dates transferred across iframes.
	*
	* @param value - The value to check
	*
	* @returns True if the given value is a date
	*
	* @example
	* // For a valid date:
	* const result = isDate(new Date())
	* //=> true
	*
	* @example
	* // For an invalid date:
	* const result = isDate(new Date(NaN))
	* //=> true
	*
	* @example
	* // For some value:
	* const result = isDate('2014-02-31')
	* //=> false
	*
	* @example
	* // For an object:
	* const result = isDate({})
	* //=> false
	*/
	function isDate(value) {
		return value instanceof Date || typeof value === "object" && Object.prototype.toString.call(value) === "[object Date]";
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/isValid.js
	/**
	* @name isValid
	* @category Common Helpers
	* @summary Is the given date valid?
	*
	* @description
	* Returns false if argument is Invalid Date and true otherwise.
	* Argument is converted to Date using `toDate`. See [toDate](https://date-fns.org/docs/toDate)
	* Invalid Date is a Date, whose time value is NaN.
	*
	* Time value of Date: http://es5.github.io/#x15.9.1.1
	*
	* @param date - The date to check
	*
	* @returns The date is valid
	*
	* @example
	* // For the valid date:
	* const result = isValid(new Date(2014, 1, 31))
	* //=> true
	*
	* @example
	* // For the value, convertible into a date:
	* const result = isValid(1393804800000)
	* //=> true
	*
	* @example
	* // For the invalid date:
	* const result = isValid(new Date(''))
	* //=> false
	*/
	function isValid(date) {
		return !(!isDate(date) && typeof date !== "number" || isNaN(+toDate(date)));
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/startOfYear.js
	/**
	* The {@link startOfYear} function options.
	*/
	/**
	* @name startOfYear
	* @category Year Helpers
	* @summary Return the start of a year for the given date.
	*
	* @description
	* Return the start of a year for the given date.
	* The result will be in the local timezone.
	*
	* @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
	* @typeParam ResultDate - The result `Date` type, it is the type returned from the context function if it is passed, or inferred from the arguments.
	*
	* @param date - The original date
	* @param options - The options
	*
	* @returns The start of a year
	*
	* @example
	* // The start of a year for 2 September 2014 11:55:00:
	* const result = startOfYear(new Date(2014, 8, 2, 11, 55, 00))
	* //=> Wed Jan 01 2014 00:00:00
	*/
	function startOfYear(date, options) {
		const date_ = toDate(date, options?.in);
		date_.setFullYear(date_.getFullYear(), 0, 1);
		date_.setHours(0, 0, 0, 0);
		return date_;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/locale/en-US/_lib/formatDistance.js
	var formatDistanceLocale = {
		lessThanXSeconds: {
			one: "less than a second",
			other: "less than {{count}} seconds"
		},
		xSeconds: {
			one: "1 second",
			other: "{{count}} seconds"
		},
		halfAMinute: "half a minute",
		lessThanXMinutes: {
			one: "less than a minute",
			other: "less than {{count}} minutes"
		},
		xMinutes: {
			one: "1 minute",
			other: "{{count}} minutes"
		},
		aboutXHours: {
			one: "about 1 hour",
			other: "about {{count}} hours"
		},
		xHours: {
			one: "1 hour",
			other: "{{count}} hours"
		},
		xDays: {
			one: "1 day",
			other: "{{count}} days"
		},
		aboutXWeeks: {
			one: "about 1 week",
			other: "about {{count}} weeks"
		},
		xWeeks: {
			one: "1 week",
			other: "{{count}} weeks"
		},
		aboutXMonths: {
			one: "about 1 month",
			other: "about {{count}} months"
		},
		xMonths: {
			one: "1 month",
			other: "{{count}} months"
		},
		aboutXYears: {
			one: "about 1 year",
			other: "about {{count}} years"
		},
		xYears: {
			one: "1 year",
			other: "{{count}} years"
		},
		overXYears: {
			one: "over 1 year",
			other: "over {{count}} years"
		},
		almostXYears: {
			one: "almost 1 year",
			other: "almost {{count}} years"
		}
	};
	var formatDistance = (token, count, options) => {
		let result;
		const tokenValue = formatDistanceLocale[token];
		if (typeof tokenValue === "string") result = tokenValue;
		else if (count === 1) result = tokenValue.one;
		else result = tokenValue.other.replace("{{count}}", count.toString());
		if (options?.addSuffix) if (options.comparison && options.comparison > 0) return "in " + result;
		else return result + " ago";
		return result;
	};
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/locale/_lib/buildFormatLongFn.js
	function buildFormatLongFn(args) {
		return (options = {}) => {
			const width = options.width ? String(options.width) : args.defaultWidth;
			return args.formats[width] || args.formats[args.defaultWidth];
		};
	}
	var formatLong = {
		date: buildFormatLongFn({
			formats: {
				full: "EEEE, MMMM do, y",
				long: "MMMM do, y",
				medium: "MMM d, y",
				short: "MM/dd/yyyy"
			},
			defaultWidth: "full"
		}),
		time: buildFormatLongFn({
			formats: {
				full: "h:mm:ss a zzzz",
				long: "h:mm:ss a z",
				medium: "h:mm:ss a",
				short: "h:mm a"
			},
			defaultWidth: "full"
		}),
		dateTime: buildFormatLongFn({
			formats: {
				full: "{{date}} 'at' {{time}}",
				long: "{{date}} 'at' {{time}}",
				medium: "{{date}}, {{time}}",
				short: "{{date}}, {{time}}"
			},
			defaultWidth: "full"
		})
	};
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/locale/en-US/_lib/formatRelative.js
	var formatRelativeLocale = {
		lastWeek: "'last' eeee 'at' p",
		yesterday: "'yesterday at' p",
		today: "'today at' p",
		tomorrow: "'tomorrow at' p",
		nextWeek: "eeee 'at' p",
		other: "P"
	};
	var formatRelative = (token, _date, _baseDate, _options) => formatRelativeLocale[token];
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/locale/_lib/buildLocalizeFn.js
	/**
	* The localize function argument callback which allows to convert raw value to
	* the actual type.
	*
	* @param value - The value to convert
	*
	* @returns The converted value
	*/
	/**
	* The map of localized values for each width.
	*/
	/**
	* The index type of the locale unit value. It types conversion of units of
	* values that don't start at 0 (i.e. quarters).
	*/
	/**
	* Converts the unit value to the tuple of values.
	*/
	/**
	* The tuple of localized era values. The first element represents BC,
	* the second element represents AD.
	*/
	/**
	* The tuple of localized quarter values. The first element represents Q1.
	*/
	/**
	* The tuple of localized day values. The first element represents Sunday.
	*/
	/**
	* The tuple of localized month values. The first element represents January.
	*/
	function buildLocalizeFn(args) {
		return (value, options) => {
			const context = options?.context ? String(options.context) : "standalone";
			let valuesArray;
			if (context === "formatting" && args.formattingValues) {
				const defaultWidth = args.defaultFormattingWidth || args.defaultWidth;
				const width = options?.width ? String(options.width) : defaultWidth;
				valuesArray = args.formattingValues[width] || args.formattingValues[defaultWidth];
			} else {
				const defaultWidth = args.defaultWidth;
				const width = options?.width ? String(options.width) : args.defaultWidth;
				valuesArray = args.values[width] || args.values[defaultWidth];
			}
			const index = args.argumentCallback ? args.argumentCallback(value) : value;
			return valuesArray[index];
		};
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/locale/en-US/_lib/localize.js
	var eraValues = {
		narrow: ["B", "A"],
		abbreviated: ["BC", "AD"],
		wide: ["Before Christ", "Anno Domini"]
	};
	var quarterValues = {
		narrow: [
			"1",
			"2",
			"3",
			"4"
		],
		abbreviated: [
			"Q1",
			"Q2",
			"Q3",
			"Q4"
		],
		wide: [
			"1st quarter",
			"2nd quarter",
			"3rd quarter",
			"4th quarter"
		]
	};
	var monthValues = {
		narrow: [
			"J",
			"F",
			"M",
			"A",
			"M",
			"J",
			"J",
			"A",
			"S",
			"O",
			"N",
			"D"
		],
		abbreviated: [
			"Jan",
			"Feb",
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sep",
			"Oct",
			"Nov",
			"Dec"
		],
		wide: [
			"January",
			"February",
			"March",
			"April",
			"May",
			"June",
			"July",
			"August",
			"September",
			"October",
			"November",
			"December"
		]
	};
	var dayValues = {
		narrow: [
			"S",
			"M",
			"T",
			"W",
			"T",
			"F",
			"S"
		],
		short: [
			"Su",
			"Mo",
			"Tu",
			"We",
			"Th",
			"Fr",
			"Sa"
		],
		abbreviated: [
			"Sun",
			"Mon",
			"Tue",
			"Wed",
			"Thu",
			"Fri",
			"Sat"
		],
		wide: [
			"Sunday",
			"Monday",
			"Tuesday",
			"Wednesday",
			"Thursday",
			"Friday",
			"Saturday"
		]
	};
	var dayPeriodValues = {
		narrow: {
			am: "a",
			pm: "p",
			midnight: "mi",
			noon: "n",
			morning: "morning",
			afternoon: "afternoon",
			evening: "evening",
			night: "night"
		},
		abbreviated: {
			am: "AM",
			pm: "PM",
			midnight: "midnight",
			noon: "noon",
			morning: "morning",
			afternoon: "afternoon",
			evening: "evening",
			night: "night"
		},
		wide: {
			am: "a.m.",
			pm: "p.m.",
			midnight: "midnight",
			noon: "noon",
			morning: "morning",
			afternoon: "afternoon",
			evening: "evening",
			night: "night"
		}
	};
	var formattingDayPeriodValues = {
		narrow: {
			am: "a",
			pm: "p",
			midnight: "mi",
			noon: "n",
			morning: "in the morning",
			afternoon: "in the afternoon",
			evening: "in the evening",
			night: "at night"
		},
		abbreviated: {
			am: "AM",
			pm: "PM",
			midnight: "midnight",
			noon: "noon",
			morning: "in the morning",
			afternoon: "in the afternoon",
			evening: "in the evening",
			night: "at night"
		},
		wide: {
			am: "a.m.",
			pm: "p.m.",
			midnight: "midnight",
			noon: "noon",
			morning: "in the morning",
			afternoon: "in the afternoon",
			evening: "in the evening",
			night: "at night"
		}
	};
	var ordinalNumber = (dirtyNumber, _options) => {
		const number = Number(dirtyNumber);
		const rem100 = number % 100;
		if (rem100 > 20 || rem100 < 10) switch (rem100 % 10) {
			case 1: return number + "st";
			case 2: return number + "nd";
			case 3: return number + "rd";
		}
		return number + "th";
	};
	var localize = {
		ordinalNumber,
		era: buildLocalizeFn({
			values: eraValues,
			defaultWidth: "wide"
		}),
		quarter: buildLocalizeFn({
			values: quarterValues,
			defaultWidth: "wide",
			argumentCallback: (quarter) => quarter - 1
		}),
		month: buildLocalizeFn({
			values: monthValues,
			defaultWidth: "wide"
		}),
		day: buildLocalizeFn({
			values: dayValues,
			defaultWidth: "wide"
		}),
		dayPeriod: buildLocalizeFn({
			values: dayPeriodValues,
			defaultWidth: "wide",
			formattingValues: formattingDayPeriodValues,
			defaultFormattingWidth: "wide"
		})
	};
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/locale/_lib/buildMatchFn.js
	function buildMatchFn(args) {
		return (string, options = {}) => {
			const width = options.width;
			const matchPattern = width && args.matchPatterns[width] || args.matchPatterns[args.defaultMatchWidth];
			const matchResult = string.match(matchPattern);
			if (!matchResult) return null;
			const matchedString = matchResult[0];
			const parsePatterns = width && args.parsePatterns[width] || args.parsePatterns[args.defaultParseWidth];
			const key = Array.isArray(parsePatterns) ? findIndex(parsePatterns, (pattern) => pattern.test(matchedString)) : findKey(parsePatterns, (pattern) => pattern.test(matchedString));
			let value;
			value = args.valueCallback ? args.valueCallback(key) : key;
			value = options.valueCallback ? options.valueCallback(value) : value;
			const rest = string.slice(matchedString.length);
			return {
				value,
				rest
			};
		};
	}
	function findKey(object, predicate) {
		for (const key in object) if (Object.prototype.hasOwnProperty.call(object, key) && predicate(object[key])) return key;
	}
	function findIndex(array, predicate) {
		for (let key = 0; key < array.length; key++) if (predicate(array[key])) return key;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/locale/_lib/buildMatchPatternFn.js
	function buildMatchPatternFn(args) {
		return (string, options = {}) => {
			const matchResult = string.match(args.matchPattern);
			if (!matchResult) return null;
			const matchedString = matchResult[0];
			const parseResult = string.match(args.parsePattern);
			if (!parseResult) return null;
			let value = args.valueCallback ? args.valueCallback(parseResult[0]) : parseResult[0];
			value = options.valueCallback ? options.valueCallback(value) : value;
			const rest = string.slice(matchedString.length);
			return {
				value,
				rest
			};
		};
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/locale/en-US.js
	/**
	* @category Locales
	* @summary English locale (United States).
	* @language English
	* @iso-639-2 eng
	* @author Sasha Koss [@kossnocorp](https://github.com/kossnocorp)
	* @author Lesha Koss [@leshakoss](https://github.com/leshakoss)
	*/
	var enUS = {
		code: "en-US",
		formatDistance,
		formatLong,
		formatRelative,
		localize,
		match: {
			ordinalNumber: buildMatchPatternFn({
				matchPattern: /^(\d+)(th|st|nd|rd)?/i,
				parsePattern: /\d+/i,
				valueCallback: (value) => parseInt(value, 10)
			}),
			era: buildMatchFn({
				matchPatterns: {
					narrow: /^(b|a)/i,
					abbreviated: /^(b\.?\s?c\.?|b\.?\s?c\.?\s?e\.?|a\.?\s?d\.?|c\.?\s?e\.?)/i,
					wide: /^(before christ|before common era|anno domini|common era)/i
				},
				defaultMatchWidth: "wide",
				parsePatterns: { any: [/^b/i, /^(a|c)/i] },
				defaultParseWidth: "any"
			}),
			quarter: buildMatchFn({
				matchPatterns: {
					narrow: /^[1234]/i,
					abbreviated: /^q[1234]/i,
					wide: /^[1234](th|st|nd|rd)? quarter/i
				},
				defaultMatchWidth: "wide",
				parsePatterns: { any: [
					/1/i,
					/2/i,
					/3/i,
					/4/i
				] },
				defaultParseWidth: "any",
				valueCallback: (index) => index + 1
			}),
			month: buildMatchFn({
				matchPatterns: {
					narrow: /^[jfmasond]/i,
					abbreviated: /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i,
					wide: /^(january|february|march|april|may|june|july|august|september|october|november|december)/i
				},
				defaultMatchWidth: "wide",
				parsePatterns: {
					narrow: [
						/^j/i,
						/^f/i,
						/^m/i,
						/^a/i,
						/^m/i,
						/^j/i,
						/^j/i,
						/^a/i,
						/^s/i,
						/^o/i,
						/^n/i,
						/^d/i
					],
					any: [
						/^ja/i,
						/^f/i,
						/^mar/i,
						/^ap/i,
						/^may/i,
						/^jun/i,
						/^jul/i,
						/^au/i,
						/^s/i,
						/^o/i,
						/^n/i,
						/^d/i
					]
				},
				defaultParseWidth: "any"
			}),
			day: buildMatchFn({
				matchPatterns: {
					narrow: /^[smtwf]/i,
					short: /^(su|mo|tu|we|th|fr|sa)/i,
					abbreviated: /^(sun|mon|tue|wed|thu|fri|sat)/i,
					wide: /^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)/i
				},
				defaultMatchWidth: "wide",
				parsePatterns: {
					narrow: [
						/^s/i,
						/^m/i,
						/^t/i,
						/^w/i,
						/^t/i,
						/^f/i,
						/^s/i
					],
					any: [
						/^su/i,
						/^m/i,
						/^tu/i,
						/^w/i,
						/^th/i,
						/^f/i,
						/^sa/i
					]
				},
				defaultParseWidth: "any"
			}),
			dayPeriod: buildMatchFn({
				matchPatterns: {
					narrow: /^(a|p|mi|n|(in the|at) (morning|afternoon|evening|night))/i,
					any: /^([ap]\.?\s?m\.?|midnight|noon|(in the|at) (morning|afternoon|evening|night))/i
				},
				defaultMatchWidth: "any",
				parsePatterns: { any: {
					am: /^a/i,
					pm: /^p/i,
					midnight: /^mi/i,
					noon: /^no/i,
					morning: /morning/i,
					afternoon: /afternoon/i,
					evening: /evening/i,
					night: /night/i
				} },
				defaultParseWidth: "any"
			})
		},
		options: {
			weekStartsOn: 0,
			firstWeekContainsDate: 1
		}
	};
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/getDayOfYear.js
	/**
	* The {@link getDayOfYear} function options.
	*/
	/**
	* @name getDayOfYear
	* @category Day Helpers
	* @summary Get the day of the year of the given date.
	*
	* @description
	* Get the day of the year of the given date.
	*
	* @param date - The given date
	* @param options - The options
	*
	* @returns The day of year
	*
	* @example
	* // Which day of the year is 2 July 2014?
	* const result = getDayOfYear(new Date(2014, 6, 2))
	* //=> 183
	*/
	function getDayOfYear(date, options) {
		const _date = toDate(date, options?.in);
		return differenceInCalendarDays(_date, startOfYear(_date)) + 1;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/getISOWeek.js
	/**
	* The {@link getISOWeek} function options.
	*/
	/**
	* @name getISOWeek
	* @category ISO Week Helpers
	* @summary Get the ISO week of the given date.
	*
	* @description
	* Get the ISO week of the given date.
	*
	* ISO week-numbering year: http://en.wikipedia.org/wiki/ISO_week_date
	*
	* @param date - The given date
	* @param options - The options
	*
	* @returns The ISO week
	*
	* @example
	* // Which week of the ISO-week numbering year is 2 January 2005?
	* const result = getISOWeek(new Date(2005, 0, 2))
	* //=> 53
	*/
	function getISOWeek(date, options) {
		const _date = toDate(date, options?.in);
		const diff = +startOfISOWeek(_date) - +startOfISOWeekYear(_date);
		return Math.round(diff / millisecondsInWeek) + 1;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/getWeekYear.js
	/**
	* The {@link getWeekYear} function options.
	*/
	/**
	* @name getWeekYear
	* @category Week-Numbering Year Helpers
	* @summary Get the local week-numbering year of the given date.
	*
	* @description
	* Get the local week-numbering year of the given date.
	* The exact calculation depends on the values of
	* `options.weekStartsOn` (which is the index of the first day of the week)
	* and `options.firstWeekContainsDate` (which is the day of January, which is always in
	* the first week of the week-numbering year)
	*
	* Week numbering: https://en.wikipedia.org/wiki/Week#The_ISO_week_date_system
	*
	* @param date - The given date
	* @param options - An object with options.
	*
	* @returns The local week-numbering year
	*
	* @example
	* // Which week numbering year is 26 December 2004 with the default settings?
	* const result = getWeekYear(new Date(2004, 11, 26))
	* //=> 2005
	*
	* @example
	* // Which week numbering year is 26 December 2004 if week starts on Saturday?
	* const result = getWeekYear(new Date(2004, 11, 26), { weekStartsOn: 6 })
	* //=> 2004
	*
	* @example
	* // Which week numbering year is 26 December 2004 if the first week contains 4 January?
	* const result = getWeekYear(new Date(2004, 11, 26), { firstWeekContainsDate: 4 })
	* //=> 2004
	*/
	function getWeekYear(date, options) {
		const _date = toDate(date, options?.in);
		const year = _date.getFullYear();
		const defaultOptions = getDefaultOptions();
		const firstWeekContainsDate = options?.firstWeekContainsDate ?? options?.locale?.options?.firstWeekContainsDate ?? defaultOptions.firstWeekContainsDate ?? defaultOptions.locale?.options?.firstWeekContainsDate ?? 1;
		const firstWeekOfNextYear = constructFrom(options?.in || date, 0);
		firstWeekOfNextYear.setFullYear(year + 1, 0, firstWeekContainsDate);
		firstWeekOfNextYear.setHours(0, 0, 0, 0);
		const startOfNextYear = startOfWeek(firstWeekOfNextYear, options);
		const firstWeekOfThisYear = constructFrom(options?.in || date, 0);
		firstWeekOfThisYear.setFullYear(year, 0, firstWeekContainsDate);
		firstWeekOfThisYear.setHours(0, 0, 0, 0);
		const startOfThisYear = startOfWeek(firstWeekOfThisYear, options);
		if (+_date >= +startOfNextYear) return year + 1;
		else if (+_date >= +startOfThisYear) return year;
		else return year - 1;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/startOfWeekYear.js
	/**
	* The {@link startOfWeekYear} function options.
	*/
	/**
	* @name startOfWeekYear
	* @category Week-Numbering Year Helpers
	* @summary Return the start of a local week-numbering year for the given date.
	*
	* @description
	* Return the start of a local week-numbering year.
	* The exact calculation depends on the values of
	* `options.weekStartsOn` (which is the index of the first day of the week)
	* and `options.firstWeekContainsDate` (which is the day of January, which is always in
	* the first week of the week-numbering year)
	*
	* Week numbering: https://en.wikipedia.org/wiki/Week#The_ISO_week_date_system
	*
	* @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
	* @typeParam ResultDate - The result `Date` type.
	*
	* @param date - The original date
	* @param options - An object with options
	*
	* @returns The start of a week-numbering year
	*
	* @example
	* // The start of an a week-numbering year for 2 July 2005 with default settings:
	* const result = startOfWeekYear(new Date(2005, 6, 2))
	* //=> Sun Dec 26 2004 00:00:00
	*
	* @example
	* // The start of a week-numbering year for 2 July 2005
	* // if Monday is the first day of week
	* // and 4 January is always in the first week of the year:
	* const result = startOfWeekYear(new Date(2005, 6, 2), {
	*   weekStartsOn: 1,
	*   firstWeekContainsDate: 4
	* })
	* //=> Mon Jan 03 2005 00:00:00
	*/
	function startOfWeekYear(date, options) {
		const defaultOptions = getDefaultOptions();
		const firstWeekContainsDate = options?.firstWeekContainsDate ?? options?.locale?.options?.firstWeekContainsDate ?? defaultOptions.firstWeekContainsDate ?? defaultOptions.locale?.options?.firstWeekContainsDate ?? 1;
		const year = getWeekYear(date, options);
		const firstWeek = constructFrom(options?.in || date, 0);
		firstWeek.setFullYear(year, 0, firstWeekContainsDate);
		firstWeek.setHours(0, 0, 0, 0);
		return startOfWeek(firstWeek, options);
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/getWeek.js
	/**
	* The {@link getWeek} function options.
	*/
	/**
	* @name getWeek
	* @category Week Helpers
	* @summary Get the local week index of the given date.
	*
	* @description
	* Get the local week index of the given date.
	* The exact calculation depends on the values of
	* `options.weekStartsOn` (which is the index of the first day of the week)
	* and `options.firstWeekContainsDate` (which is the day of January, which is always in
	* the first week of the week-numbering year)
	*
	* Week numbering: https://en.wikipedia.org/wiki/Week#The_ISO_week_date_system
	*
	* @param date - The given date
	* @param options - An object with options
	*
	* @returns The week
	*
	* @example
	* // Which week of the local week numbering year is 2 January 2005 with default options?
	* const result = getWeek(new Date(2005, 0, 2))
	* //=> 2
	*
	* @example
	* // Which week of the local week numbering year is 2 January 2005,
	* // if Monday is the first day of the week,
	* // and the first week of the year always contains 4 January?
	* const result = getWeek(new Date(2005, 0, 2), {
	*   weekStartsOn: 1,
	*   firstWeekContainsDate: 4
	* })
	* //=> 53
	*/
	function getWeek(date, options) {
		const _date = toDate(date, options?.in);
		const diff = +startOfWeek(_date, options) - +startOfWeekYear(_date, options);
		return Math.round(diff / millisecondsInWeek) + 1;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/_lib/addLeadingZeros.js
	function addLeadingZeros(number, targetLength) {
		return (number < 0 ? "-" : "") + Math.abs(number).toString().padStart(targetLength, "0");
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/_lib/format/lightFormatters.js
	var lightFormatters = {
		y(date, token) {
			const signedYear = date.getFullYear();
			const year = signedYear > 0 ? signedYear : 1 - signedYear;
			return addLeadingZeros(token === "yy" ? year % 100 : year, token.length);
		},
		M(date, token) {
			const month = date.getMonth();
			return token === "M" ? String(month + 1) : addLeadingZeros(month + 1, 2);
		},
		d(date, token) {
			return addLeadingZeros(date.getDate(), token.length);
		},
		a(date, token) {
			const dayPeriodEnumValue = date.getHours() / 12 >= 1 ? "pm" : "am";
			switch (token) {
				case "a":
				case "aa": return dayPeriodEnumValue.toUpperCase();
				case "aaa": return dayPeriodEnumValue;
				case "aaaaa": return dayPeriodEnumValue[0];
				default: return dayPeriodEnumValue === "am" ? "a.m." : "p.m.";
			}
		},
		h(date, token) {
			return addLeadingZeros(date.getHours() % 12 || 12, token.length);
		},
		H(date, token) {
			return addLeadingZeros(date.getHours(), token.length);
		},
		m(date, token) {
			return addLeadingZeros(date.getMinutes(), token.length);
		},
		s(date, token) {
			return addLeadingZeros(date.getSeconds(), token.length);
		},
		S(date, token) {
			const numberOfDigits = token.length;
			const milliseconds = date.getMilliseconds();
			return addLeadingZeros(Math.trunc(milliseconds * Math.pow(10, numberOfDigits - 3)), token.length);
		}
	};
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/_lib/format/formatters.js
	var dayPeriodEnum = {
		am: "am",
		pm: "pm",
		midnight: "midnight",
		noon: "noon",
		morning: "morning",
		afternoon: "afternoon",
		evening: "evening",
		night: "night"
	};
	var formatters = {
		G: function(date, token, localize) {
			const era = date.getFullYear() > 0 ? 1 : 0;
			switch (token) {
				case "G":
				case "GG":
				case "GGG": return localize.era(era, { width: "abbreviated" });
				case "GGGGG": return localize.era(era, { width: "narrow" });
				default: return localize.era(era, { width: "wide" });
			}
		},
		y: function(date, token, localize) {
			if (token === "yo") {
				const signedYear = date.getFullYear();
				const year = signedYear > 0 ? signedYear : 1 - signedYear;
				return localize.ordinalNumber(year, { unit: "year" });
			}
			return lightFormatters.y(date, token);
		},
		Y: function(date, token, localize, options) {
			const signedWeekYear = getWeekYear(date, options);
			const weekYear = signedWeekYear > 0 ? signedWeekYear : 1 - signedWeekYear;
			if (token === "YY") return addLeadingZeros(weekYear % 100, 2);
			if (token === "Yo") return localize.ordinalNumber(weekYear, { unit: "year" });
			return addLeadingZeros(weekYear, token.length);
		},
		R: function(date, token) {
			return addLeadingZeros(getISOWeekYear(date), token.length);
		},
		u: function(date, token) {
			return addLeadingZeros(date.getFullYear(), token.length);
		},
		Q: function(date, token, localize) {
			const quarter = Math.ceil((date.getMonth() + 1) / 3);
			switch (token) {
				case "Q": return String(quarter);
				case "QQ": return addLeadingZeros(quarter, 2);
				case "Qo": return localize.ordinalNumber(quarter, { unit: "quarter" });
				case "QQQ": return localize.quarter(quarter, {
					width: "abbreviated",
					context: "formatting"
				});
				case "QQQQQ": return localize.quarter(quarter, {
					width: "narrow",
					context: "formatting"
				});
				default: return localize.quarter(quarter, {
					width: "wide",
					context: "formatting"
				});
			}
		},
		q: function(date, token, localize) {
			const quarter = Math.ceil((date.getMonth() + 1) / 3);
			switch (token) {
				case "q": return String(quarter);
				case "qq": return addLeadingZeros(quarter, 2);
				case "qo": return localize.ordinalNumber(quarter, { unit: "quarter" });
				case "qqq": return localize.quarter(quarter, {
					width: "abbreviated",
					context: "standalone"
				});
				case "qqqqq": return localize.quarter(quarter, {
					width: "narrow",
					context: "standalone"
				});
				default: return localize.quarter(quarter, {
					width: "wide",
					context: "standalone"
				});
			}
		},
		M: function(date, token, localize) {
			const month = date.getMonth();
			switch (token) {
				case "M":
				case "MM": return lightFormatters.M(date, token);
				case "Mo": return localize.ordinalNumber(month + 1, { unit: "month" });
				case "MMM": return localize.month(month, {
					width: "abbreviated",
					context: "formatting"
				});
				case "MMMMM": return localize.month(month, {
					width: "narrow",
					context: "formatting"
				});
				default: return localize.month(month, {
					width: "wide",
					context: "formatting"
				});
			}
		},
		L: function(date, token, localize) {
			const month = date.getMonth();
			switch (token) {
				case "L": return String(month + 1);
				case "LL": return addLeadingZeros(month + 1, 2);
				case "Lo": return localize.ordinalNumber(month + 1, { unit: "month" });
				case "LLL": return localize.month(month, {
					width: "abbreviated",
					context: "standalone"
				});
				case "LLLLL": return localize.month(month, {
					width: "narrow",
					context: "standalone"
				});
				default: return localize.month(month, {
					width: "wide",
					context: "standalone"
				});
			}
		},
		w: function(date, token, localize, options) {
			const week = getWeek(date, options);
			if (token === "wo") return localize.ordinalNumber(week, { unit: "week" });
			return addLeadingZeros(week, token.length);
		},
		I: function(date, token, localize) {
			const isoWeek = getISOWeek(date);
			if (token === "Io") return localize.ordinalNumber(isoWeek, { unit: "week" });
			return addLeadingZeros(isoWeek, token.length);
		},
		d: function(date, token, localize) {
			if (token === "do") return localize.ordinalNumber(date.getDate(), { unit: "date" });
			return lightFormatters.d(date, token);
		},
		D: function(date, token, localize) {
			const dayOfYear = getDayOfYear(date);
			if (token === "Do") return localize.ordinalNumber(dayOfYear, { unit: "dayOfYear" });
			return addLeadingZeros(dayOfYear, token.length);
		},
		E: function(date, token, localize) {
			const dayOfWeek = date.getDay();
			switch (token) {
				case "E":
				case "EE":
				case "EEE": return localize.day(dayOfWeek, {
					width: "abbreviated",
					context: "formatting"
				});
				case "EEEEE": return localize.day(dayOfWeek, {
					width: "narrow",
					context: "formatting"
				});
				case "EEEEEE": return localize.day(dayOfWeek, {
					width: "short",
					context: "formatting"
				});
				default: return localize.day(dayOfWeek, {
					width: "wide",
					context: "formatting"
				});
			}
		},
		e: function(date, token, localize, options) {
			const dayOfWeek = date.getDay();
			const localDayOfWeek = (dayOfWeek - options.weekStartsOn + 8) % 7 || 7;
			switch (token) {
				case "e": return String(localDayOfWeek);
				case "ee": return addLeadingZeros(localDayOfWeek, 2);
				case "eo": return localize.ordinalNumber(localDayOfWeek, { unit: "day" });
				case "eee": return localize.day(dayOfWeek, {
					width: "abbreviated",
					context: "formatting"
				});
				case "eeeee": return localize.day(dayOfWeek, {
					width: "narrow",
					context: "formatting"
				});
				case "eeeeee": return localize.day(dayOfWeek, {
					width: "short",
					context: "formatting"
				});
				default: return localize.day(dayOfWeek, {
					width: "wide",
					context: "formatting"
				});
			}
		},
		c: function(date, token, localize, options) {
			const dayOfWeek = date.getDay();
			const localDayOfWeek = (dayOfWeek - options.weekStartsOn + 8) % 7 || 7;
			switch (token) {
				case "c": return String(localDayOfWeek);
				case "cc": return addLeadingZeros(localDayOfWeek, token.length);
				case "co": return localize.ordinalNumber(localDayOfWeek, { unit: "day" });
				case "ccc": return localize.day(dayOfWeek, {
					width: "abbreviated",
					context: "standalone"
				});
				case "ccccc": return localize.day(dayOfWeek, {
					width: "narrow",
					context: "standalone"
				});
				case "cccccc": return localize.day(dayOfWeek, {
					width: "short",
					context: "standalone"
				});
				default: return localize.day(dayOfWeek, {
					width: "wide",
					context: "standalone"
				});
			}
		},
		i: function(date, token, localize) {
			const dayOfWeek = date.getDay();
			const isoDayOfWeek = dayOfWeek === 0 ? 7 : dayOfWeek;
			switch (token) {
				case "i": return String(isoDayOfWeek);
				case "ii": return addLeadingZeros(isoDayOfWeek, token.length);
				case "io": return localize.ordinalNumber(isoDayOfWeek, { unit: "day" });
				case "iii": return localize.day(dayOfWeek, {
					width: "abbreviated",
					context: "formatting"
				});
				case "iiiii": return localize.day(dayOfWeek, {
					width: "narrow",
					context: "formatting"
				});
				case "iiiiii": return localize.day(dayOfWeek, {
					width: "short",
					context: "formatting"
				});
				default: return localize.day(dayOfWeek, {
					width: "wide",
					context: "formatting"
				});
			}
		},
		a: function(date, token, localize) {
			const dayPeriodEnumValue = date.getHours() / 12 >= 1 ? "pm" : "am";
			switch (token) {
				case "a":
				case "aa": return localize.dayPeriod(dayPeriodEnumValue, {
					width: "abbreviated",
					context: "formatting"
				});
				case "aaa": return localize.dayPeriod(dayPeriodEnumValue, {
					width: "abbreviated",
					context: "formatting"
				}).toLowerCase();
				case "aaaaa": return localize.dayPeriod(dayPeriodEnumValue, {
					width: "narrow",
					context: "formatting"
				});
				default: return localize.dayPeriod(dayPeriodEnumValue, {
					width: "wide",
					context: "formatting"
				});
			}
		},
		b: function(date, token, localize) {
			const hours = date.getHours();
			let dayPeriodEnumValue;
			if (hours === 12) dayPeriodEnumValue = dayPeriodEnum.noon;
			else if (hours === 0) dayPeriodEnumValue = dayPeriodEnum.midnight;
			else dayPeriodEnumValue = hours / 12 >= 1 ? "pm" : "am";
			switch (token) {
				case "b":
				case "bb": return localize.dayPeriod(dayPeriodEnumValue, {
					width: "abbreviated",
					context: "formatting"
				});
				case "bbb": return localize.dayPeriod(dayPeriodEnumValue, {
					width: "abbreviated",
					context: "formatting"
				}).toLowerCase();
				case "bbbbb": return localize.dayPeriod(dayPeriodEnumValue, {
					width: "narrow",
					context: "formatting"
				});
				default: return localize.dayPeriod(dayPeriodEnumValue, {
					width: "wide",
					context: "formatting"
				});
			}
		},
		B: function(date, token, localize) {
			const hours = date.getHours();
			let dayPeriodEnumValue;
			if (hours >= 17) dayPeriodEnumValue = dayPeriodEnum.evening;
			else if (hours >= 12) dayPeriodEnumValue = dayPeriodEnum.afternoon;
			else if (hours >= 4) dayPeriodEnumValue = dayPeriodEnum.morning;
			else dayPeriodEnumValue = dayPeriodEnum.night;
			switch (token) {
				case "B":
				case "BB":
				case "BBB": return localize.dayPeriod(dayPeriodEnumValue, {
					width: "abbreviated",
					context: "formatting"
				});
				case "BBBBB": return localize.dayPeriod(dayPeriodEnumValue, {
					width: "narrow",
					context: "formatting"
				});
				default: return localize.dayPeriod(dayPeriodEnumValue, {
					width: "wide",
					context: "formatting"
				});
			}
		},
		h: function(date, token, localize) {
			if (token === "ho") {
				let hours = date.getHours() % 12;
				if (hours === 0) hours = 12;
				return localize.ordinalNumber(hours, { unit: "hour" });
			}
			return lightFormatters.h(date, token);
		},
		H: function(date, token, localize) {
			if (token === "Ho") return localize.ordinalNumber(date.getHours(), { unit: "hour" });
			return lightFormatters.H(date, token);
		},
		K: function(date, token, localize) {
			const hours = date.getHours() % 12;
			if (token === "Ko") return localize.ordinalNumber(hours, { unit: "hour" });
			return addLeadingZeros(hours, token.length);
		},
		k: function(date, token, localize) {
			let hours = date.getHours();
			if (hours === 0) hours = 24;
			if (token === "ko") return localize.ordinalNumber(hours, { unit: "hour" });
			return addLeadingZeros(hours, token.length);
		},
		m: function(date, token, localize) {
			if (token === "mo") return localize.ordinalNumber(date.getMinutes(), { unit: "minute" });
			return lightFormatters.m(date, token);
		},
		s: function(date, token, localize) {
			if (token === "so") return localize.ordinalNumber(date.getSeconds(), { unit: "second" });
			return lightFormatters.s(date, token);
		},
		S: function(date, token) {
			return lightFormatters.S(date, token);
		},
		X: function(date, token, _localize) {
			const timezoneOffset = date.getTimezoneOffset();
			if (timezoneOffset === 0) return "Z";
			switch (token) {
				case "X": return formatTimezoneWithOptionalMinutes(timezoneOffset);
				case "XXXX":
				case "XX": return formatTimezone(timezoneOffset);
				default: return formatTimezone(timezoneOffset, ":");
			}
		},
		x: function(date, token, _localize) {
			const timezoneOffset = date.getTimezoneOffset();
			switch (token) {
				case "x": return formatTimezoneWithOptionalMinutes(timezoneOffset);
				case "xxxx":
				case "xx": return formatTimezone(timezoneOffset);
				default: return formatTimezone(timezoneOffset, ":");
			}
		},
		O: function(date, token, _localize) {
			const timezoneOffset = date.getTimezoneOffset();
			switch (token) {
				case "O":
				case "OO":
				case "OOO": return "GMT" + formatTimezoneShort(timezoneOffset, ":");
				default: return "GMT" + formatTimezone(timezoneOffset, ":");
			}
		},
		z: function(date, token, _localize) {
			const timezoneOffset = date.getTimezoneOffset();
			switch (token) {
				case "z":
				case "zz":
				case "zzz": return "GMT" + formatTimezoneShort(timezoneOffset, ":");
				default: return "GMT" + formatTimezone(timezoneOffset, ":");
			}
		},
		t: function(date, token, _localize) {
			return addLeadingZeros(Math.trunc(+date / 1e3), token.length);
		},
		T: function(date, token, _localize) {
			return addLeadingZeros(+date, token.length);
		}
	};
	function formatTimezoneShort(offset, delimiter = "") {
		const sign = offset > 0 ? "-" : "+";
		const absOffset = Math.abs(offset);
		const hours = Math.trunc(absOffset / 60);
		const minutes = absOffset % 60;
		if (minutes === 0) return sign + String(hours);
		return sign + String(hours) + delimiter + addLeadingZeros(minutes, 2);
	}
	function formatTimezoneWithOptionalMinutes(offset, delimiter) {
		if (offset % 60 === 0) return (offset > 0 ? "-" : "+") + addLeadingZeros(Math.abs(offset) / 60, 2);
		return formatTimezone(offset, delimiter);
	}
	function formatTimezone(offset, delimiter = "") {
		const sign = offset > 0 ? "-" : "+";
		const absOffset = Math.abs(offset);
		const hours = addLeadingZeros(Math.trunc(absOffset / 60), 2);
		const minutes = addLeadingZeros(absOffset % 60, 2);
		return sign + hours + delimiter + minutes;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/_lib/format/longFormatters.js
	var dateLongFormatter = (pattern, formatLong) => {
		switch (pattern) {
			case "P": return formatLong.date({ width: "short" });
			case "PP": return formatLong.date({ width: "medium" });
			case "PPP": return formatLong.date({ width: "long" });
			default: return formatLong.date({ width: "full" });
		}
	};
	var timeLongFormatter = (pattern, formatLong) => {
		switch (pattern) {
			case "p": return formatLong.time({ width: "short" });
			case "pp": return formatLong.time({ width: "medium" });
			case "ppp": return formatLong.time({ width: "long" });
			default: return formatLong.time({ width: "full" });
		}
	};
	var dateTimeLongFormatter = (pattern, formatLong) => {
		const matchResult = pattern.match(/(P+)(p+)?/) || [];
		const datePattern = matchResult[1];
		const timePattern = matchResult[2];
		if (!timePattern) return dateLongFormatter(pattern, formatLong);
		let dateTimeFormat;
		switch (datePattern) {
			case "P":
				dateTimeFormat = formatLong.dateTime({ width: "short" });
				break;
			case "PP":
				dateTimeFormat = formatLong.dateTime({ width: "medium" });
				break;
			case "PPP":
				dateTimeFormat = formatLong.dateTime({ width: "long" });
				break;
			default:
				dateTimeFormat = formatLong.dateTime({ width: "full" });
				break;
		}
		return dateTimeFormat.replace("{{date}}", dateLongFormatter(datePattern, formatLong)).replace("{{time}}", timeLongFormatter(timePattern, formatLong));
	};
	var longFormatters = {
		p: timeLongFormatter,
		P: dateTimeLongFormatter
	};
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/_lib/protectedTokens.js
	var dayOfYearTokenRE = /^D+$/;
	var weekYearTokenRE = /^Y+$/;
	var throwTokens = [
		"D",
		"DD",
		"YY",
		"YYYY"
	];
	function isProtectedDayOfYearToken(token) {
		return dayOfYearTokenRE.test(token);
	}
	function isProtectedWeekYearToken(token) {
		return weekYearTokenRE.test(token);
	}
	function warnOrThrowProtectedError(token, format, input) {
		const _message = message(token, format, input);
		console.warn(_message);
		if (throwTokens.includes(token)) throw new RangeError(_message);
	}
	function message(token, format, input) {
		const subject = token[0] === "Y" ? "years" : "days of the month";
		return `Use \`${token.toLowerCase()}\` instead of \`${token}\` (in \`${format}\`) for formatting ${subject} to the input \`${input}\`; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md`;
	}
	//#endregion
	//#region node_modules/.pnpm/date-fns@4.1.0/node_modules/date-fns/format.js
	var formattingTokensRegExp = /[yYQqMLwIdDecihHKkms]o|(\w)\1*|''|'(''|[^'])+('|$)|./g;
	var longFormattingTokensRegExp = /P+p+|P+|p+|''|'(''|[^'])+('|$)|./g;
	var escapedStringRegExp = /^'([^]*?)'?$/;
	var doubleQuoteRegExp = /''/g;
	var unescapedLatinCharacterRegExp = /[a-zA-Z]/;
	/**
	* The {@link format} function options.
	*/
	/**
	* @name format
	* @alias formatDate
	* @category Common Helpers
	* @summary Format the date.
	*
	* @description
	* Return the formatted date string in the given format. The result may vary by locale.
	*
	* > ⚠️ Please note that the `format` tokens differ from Moment.js and other libraries.
	* > See: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
	*
	* The characters wrapped between two single quotes characters (') are escaped.
	* Two single quotes in a row, whether inside or outside a quoted sequence, represent a 'real' single quote.
	* (see the last example)
	*
	* Format of the string is based on Unicode Technical Standard #35:
	* https://www.unicode.org/reports/tr35/tr35-dates.html#Date_Field_Symbol_Table
	* with a few additions (see note 7 below the table).
	*
	* Accepted patterns:
	* | Unit                            | Pattern | Result examples                   | Notes |
	* |---------------------------------|---------|-----------------------------------|-------|
	* | Era                             | G..GGG  | AD, BC                            |       |
	* |                                 | GGGG    | Anno Domini, Before Christ        | 2     |
	* |                                 | GGGGG   | A, B                              |       |
	* | Calendar year                   | y       | 44, 1, 1900, 2017                 | 5     |
	* |                                 | yo      | 44th, 1st, 0th, 17th              | 5,7   |
	* |                                 | yy      | 44, 01, 00, 17                    | 5     |
	* |                                 | yyy     | 044, 001, 1900, 2017              | 5     |
	* |                                 | yyyy    | 0044, 0001, 1900, 2017            | 5     |
	* |                                 | yyyyy   | ...                               | 3,5   |
	* | Local week-numbering year       | Y       | 44, 1, 1900, 2017                 | 5     |
	* |                                 | Yo      | 44th, 1st, 1900th, 2017th         | 5,7   |
	* |                                 | YY      | 44, 01, 00, 17                    | 5,8   |
	* |                                 | YYY     | 044, 001, 1900, 2017              | 5     |
	* |                                 | YYYY    | 0044, 0001, 1900, 2017            | 5,8   |
	* |                                 | YYYYY   | ...                               | 3,5   |
	* | ISO week-numbering year         | R       | -43, 0, 1, 1900, 2017             | 5,7   |
	* |                                 | RR      | -43, 00, 01, 1900, 2017           | 5,7   |
	* |                                 | RRR     | -043, 000, 001, 1900, 2017        | 5,7   |
	* |                                 | RRRR    | -0043, 0000, 0001, 1900, 2017     | 5,7   |
	* |                                 | RRRRR   | ...                               | 3,5,7 |
	* | Extended year                   | u       | -43, 0, 1, 1900, 2017             | 5     |
	* |                                 | uu      | -43, 01, 1900, 2017               | 5     |
	* |                                 | uuu     | -043, 001, 1900, 2017             | 5     |
	* |                                 | uuuu    | -0043, 0001, 1900, 2017           | 5     |
	* |                                 | uuuuu   | ...                               | 3,5   |
	* | Quarter (formatting)            | Q       | 1, 2, 3, 4                        |       |
	* |                                 | Qo      | 1st, 2nd, 3rd, 4th                | 7     |
	* |                                 | QQ      | 01, 02, 03, 04                    |       |
	* |                                 | QQQ     | Q1, Q2, Q3, Q4                    |       |
	* |                                 | QQQQ    | 1st quarter, 2nd quarter, ...     | 2     |
	* |                                 | QQQQQ   | 1, 2, 3, 4                        | 4     |
	* | Quarter (stand-alone)           | q       | 1, 2, 3, 4                        |       |
	* |                                 | qo      | 1st, 2nd, 3rd, 4th                | 7     |
	* |                                 | qq      | 01, 02, 03, 04                    |       |
	* |                                 | qqq     | Q1, Q2, Q3, Q4                    |       |
	* |                                 | qqqq    | 1st quarter, 2nd quarter, ...     | 2     |
	* |                                 | qqqqq   | 1, 2, 3, 4                        | 4     |
	* | Month (formatting)              | M       | 1, 2, ..., 12                     |       |
	* |                                 | Mo      | 1st, 2nd, ..., 12th               | 7     |
	* |                                 | MM      | 01, 02, ..., 12                   |       |
	* |                                 | MMM     | Jan, Feb, ..., Dec                |       |
	* |                                 | MMMM    | January, February, ..., December  | 2     |
	* |                                 | MMMMM   | J, F, ..., D                      |       |
	* | Month (stand-alone)             | L       | 1, 2, ..., 12                     |       |
	* |                                 | Lo      | 1st, 2nd, ..., 12th               | 7     |
	* |                                 | LL      | 01, 02, ..., 12                   |       |
	* |                                 | LLL     | Jan, Feb, ..., Dec                |       |
	* |                                 | LLLL    | January, February, ..., December  | 2     |
	* |                                 | LLLLL   | J, F, ..., D                      |       |
	* | Local week of year              | w       | 1, 2, ..., 53                     |       |
	* |                                 | wo      | 1st, 2nd, ..., 53th               | 7     |
	* |                                 | ww      | 01, 02, ..., 53                   |       |
	* | ISO week of year                | I       | 1, 2, ..., 53                     | 7     |
	* |                                 | Io      | 1st, 2nd, ..., 53th               | 7     |
	* |                                 | II      | 01, 02, ..., 53                   | 7     |
	* | Day of month                    | d       | 1, 2, ..., 31                     |       |
	* |                                 | do      | 1st, 2nd, ..., 31st               | 7     |
	* |                                 | dd      | 01, 02, ..., 31                   |       |
	* | Day of year                     | D       | 1, 2, ..., 365, 366               | 9     |
	* |                                 | Do      | 1st, 2nd, ..., 365th, 366th       | 7     |
	* |                                 | DD      | 01, 02, ..., 365, 366             | 9     |
	* |                                 | DDD     | 001, 002, ..., 365, 366           |       |
	* |                                 | DDDD    | ...                               | 3     |
	* | Day of week (formatting)        | E..EEE  | Mon, Tue, Wed, ..., Sun           |       |
	* |                                 | EEEE    | Monday, Tuesday, ..., Sunday      | 2     |
	* |                                 | EEEEE   | M, T, W, T, F, S, S               |       |
	* |                                 | EEEEEE  | Mo, Tu, We, Th, Fr, Sa, Su        |       |
	* | ISO day of week (formatting)    | i       | 1, 2, 3, ..., 7                   | 7     |
	* |                                 | io      | 1st, 2nd, ..., 7th                | 7     |
	* |                                 | ii      | 01, 02, ..., 07                   | 7     |
	* |                                 | iii     | Mon, Tue, Wed, ..., Sun           | 7     |
	* |                                 | iiii    | Monday, Tuesday, ..., Sunday      | 2,7   |
	* |                                 | iiiii   | M, T, W, T, F, S, S               | 7     |
	* |                                 | iiiiii  | Mo, Tu, We, Th, Fr, Sa, Su        | 7     |
	* | Local day of week (formatting)  | e       | 2, 3, 4, ..., 1                   |       |
	* |                                 | eo      | 2nd, 3rd, ..., 1st                | 7     |
	* |                                 | ee      | 02, 03, ..., 01                   |       |
	* |                                 | eee     | Mon, Tue, Wed, ..., Sun           |       |
	* |                                 | eeee    | Monday, Tuesday, ..., Sunday      | 2     |
	* |                                 | eeeee   | M, T, W, T, F, S, S               |       |
	* |                                 | eeeeee  | Mo, Tu, We, Th, Fr, Sa, Su        |       |
	* | Local day of week (stand-alone) | c       | 2, 3, 4, ..., 1                   |       |
	* |                                 | co      | 2nd, 3rd, ..., 1st                | 7     |
	* |                                 | cc      | 02, 03, ..., 01                   |       |
	* |                                 | ccc     | Mon, Tue, Wed, ..., Sun           |       |
	* |                                 | cccc    | Monday, Tuesday, ..., Sunday      | 2     |
	* |                                 | ccccc   | M, T, W, T, F, S, S               |       |
	* |                                 | cccccc  | Mo, Tu, We, Th, Fr, Sa, Su        |       |
	* | AM, PM                          | a..aa   | AM, PM                            |       |
	* |                                 | aaa     | am, pm                            |       |
	* |                                 | aaaa    | a.m., p.m.                        | 2     |
	* |                                 | aaaaa   | a, p                              |       |
	* | AM, PM, noon, midnight          | b..bb   | AM, PM, noon, midnight            |       |
	* |                                 | bbb     | am, pm, noon, midnight            |       |
	* |                                 | bbbb    | a.m., p.m., noon, midnight        | 2     |
	* |                                 | bbbbb   | a, p, n, mi                       |       |
	* | Flexible day period             | B..BBB  | at night, in the morning, ...     |       |
	* |                                 | BBBB    | at night, in the morning, ...     | 2     |
	* |                                 | BBBBB   | at night, in the morning, ...     |       |
	* | Hour [1-12]                     | h       | 1, 2, ..., 11, 12                 |       |
	* |                                 | ho      | 1st, 2nd, ..., 11th, 12th         | 7     |
	* |                                 | hh      | 01, 02, ..., 11, 12               |       |
	* | Hour [0-23]                     | H       | 0, 1, 2, ..., 23                  |       |
	* |                                 | Ho      | 0th, 1st, 2nd, ..., 23rd          | 7     |
	* |                                 | HH      | 00, 01, 02, ..., 23               |       |
	* | Hour [0-11]                     | K       | 1, 2, ..., 11, 0                  |       |
	* |                                 | Ko      | 1st, 2nd, ..., 11th, 0th          | 7     |
	* |                                 | KK      | 01, 02, ..., 11, 00               |       |
	* | Hour [1-24]                     | k       | 24, 1, 2, ..., 23                 |       |
	* |                                 | ko      | 24th, 1st, 2nd, ..., 23rd         | 7     |
	* |                                 | kk      | 24, 01, 02, ..., 23               |       |
	* | Minute                          | m       | 0, 1, ..., 59                     |       |
	* |                                 | mo      | 0th, 1st, ..., 59th               | 7     |
	* |                                 | mm      | 00, 01, ..., 59                   |       |
	* | Second                          | s       | 0, 1, ..., 59                     |       |
	* |                                 | so      | 0th, 1st, ..., 59th               | 7     |
	* |                                 | ss      | 00, 01, ..., 59                   |       |
	* | Fraction of second              | S       | 0, 1, ..., 9                      |       |
	* |                                 | SS      | 00, 01, ..., 99                   |       |
	* |                                 | SSS     | 000, 001, ..., 999                |       |
	* |                                 | SSSS    | ...                               | 3     |
	* | Timezone (ISO-8601 w/ Z)        | X       | -08, +0530, Z                     |       |
	* |                                 | XX      | -0800, +0530, Z                   |       |
	* |                                 | XXX     | -08:00, +05:30, Z                 |       |
	* |                                 | XXXX    | -0800, +0530, Z, +123456          | 2     |
	* |                                 | XXXXX   | -08:00, +05:30, Z, +12:34:56      |       |
	* | Timezone (ISO-8601 w/o Z)       | x       | -08, +0530, +00                   |       |
	* |                                 | xx      | -0800, +0530, +0000               |       |
	* |                                 | xxx     | -08:00, +05:30, +00:00            | 2     |
	* |                                 | xxxx    | -0800, +0530, +0000, +123456      |       |
	* |                                 | xxxxx   | -08:00, +05:30, +00:00, +12:34:56 |       |
	* | Timezone (GMT)                  | O...OOO | GMT-8, GMT+5:30, GMT+0            |       |
	* |                                 | OOOO    | GMT-08:00, GMT+05:30, GMT+00:00   | 2     |
	* | Timezone (specific non-locat.)  | z...zzz | GMT-8, GMT+5:30, GMT+0            | 6     |
	* |                                 | zzzz    | GMT-08:00, GMT+05:30, GMT+00:00   | 2,6   |
	* | Seconds timestamp               | t       | 512969520                         | 7     |
	* |                                 | tt      | ...                               | 3,7   |
	* | Milliseconds timestamp          | T       | 512969520900                      | 7     |
	* |                                 | TT      | ...                               | 3,7   |
	* | Long localized date             | P       | 04/29/1453                        | 7     |
	* |                                 | PP      | Apr 29, 1453                      | 7     |
	* |                                 | PPP     | April 29th, 1453                  | 7     |
	* |                                 | PPPP    | Friday, April 29th, 1453          | 2,7   |
	* | Long localized time             | p       | 12:00 AM                          | 7     |
	* |                                 | pp      | 12:00:00 AM                       | 7     |
	* |                                 | ppp     | 12:00:00 AM GMT+2                 | 7     |
	* |                                 | pppp    | 12:00:00 AM GMT+02:00             | 2,7   |
	* | Combination of date and time    | Pp      | 04/29/1453, 12:00 AM              | 7     |
	* |                                 | PPpp    | Apr 29, 1453, 12:00:00 AM         | 7     |
	* |                                 | PPPppp  | April 29th, 1453 at ...           | 7     |
	* |                                 | PPPPpppp| Friday, April 29th, 1453 at ...   | 2,7   |
	* Notes:
	* 1. "Formatting" units (e.g. formatting quarter) in the default en-US locale
	*    are the same as "stand-alone" units, but are different in some languages.
	*    "Formatting" units are declined according to the rules of the language
	*    in the context of a date. "Stand-alone" units are always nominative singular:
	*
	*    `format(new Date(2017, 10, 6), 'do LLLL', {locale: cs}) //=> '6. listopad'`
	*
	*    `format(new Date(2017, 10, 6), 'do MMMM', {locale: cs}) //=> '6. listopadu'`
	*
	* 2. Any sequence of the identical letters is a pattern, unless it is escaped by
	*    the single quote characters (see below).
	*    If the sequence is longer than listed in table (e.g. `EEEEEEEEEEE`)
	*    the output will be the same as default pattern for this unit, usually
	*    the longest one (in case of ISO weekdays, `EEEE`). Default patterns for units
	*    are marked with "2" in the last column of the table.
	*
	*    `format(new Date(2017, 10, 6), 'MMM') //=> 'Nov'`
	*
	*    `format(new Date(2017, 10, 6), 'MMMM') //=> 'November'`
	*
	*    `format(new Date(2017, 10, 6), 'MMMMM') //=> 'N'`
	*
	*    `format(new Date(2017, 10, 6), 'MMMMMM') //=> 'November'`
	*
	*    `format(new Date(2017, 10, 6), 'MMMMMMM') //=> 'November'`
	*
	* 3. Some patterns could be unlimited length (such as `yyyyyyyy`).
	*    The output will be padded with zeros to match the length of the pattern.
	*
	*    `format(new Date(2017, 10, 6), 'yyyyyyyy') //=> '00002017'`
	*
	* 4. `QQQQQ` and `qqqqq` could be not strictly numerical in some locales.
	*    These tokens represent the shortest form of the quarter.
	*
	* 5. The main difference between `y` and `u` patterns are B.C. years:
	*
	*    | Year | `y` | `u` |
	*    |------|-----|-----|
	*    | AC 1 |   1 |   1 |
	*    | BC 1 |   1 |   0 |
	*    | BC 2 |   2 |  -1 |
	*
	*    Also `yy` always returns the last two digits of a year,
	*    while `uu` pads single digit years to 2 characters and returns other years unchanged:
	*
	*    | Year | `yy` | `uu` |
	*    |------|------|------|
	*    | 1    |   01 |   01 |
	*    | 14   |   14 |   14 |
	*    | 376  |   76 |  376 |
	*    | 1453 |   53 | 1453 |
	*
	*    The same difference is true for local and ISO week-numbering years (`Y` and `R`),
	*    except local week-numbering years are dependent on `options.weekStartsOn`
	*    and `options.firstWeekContainsDate` (compare [getISOWeekYear](https://date-fns.org/docs/getISOWeekYear)
	*    and [getWeekYear](https://date-fns.org/docs/getWeekYear)).
	*
	* 6. Specific non-location timezones are currently unavailable in `date-fns`,
	*    so right now these tokens fall back to GMT timezones.
	*
	* 7. These patterns are not in the Unicode Technical Standard #35:
	*    - `i`: ISO day of week
	*    - `I`: ISO week of year
	*    - `R`: ISO week-numbering year
	*    - `t`: seconds timestamp
	*    - `T`: milliseconds timestamp
	*    - `o`: ordinal number modifier
	*    - `P`: long localized date
	*    - `p`: long localized time
	*
	* 8. `YY` and `YYYY` tokens represent week-numbering years but they are often confused with years.
	*    You should enable `options.useAdditionalWeekYearTokens` to use them. See: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
	*
	* 9. `D` and `DD` tokens represent days of the year but they are often confused with days of the month.
	*    You should enable `options.useAdditionalDayOfYearTokens` to use them. See: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
	*
	* @param date - The original date
	* @param format - The string of tokens
	* @param options - An object with options
	*
	* @returns The formatted date string
	*
	* @throws `date` must not be Invalid Date
	* @throws `options.locale` must contain `localize` property
	* @throws `options.locale` must contain `formatLong` property
	* @throws use `yyyy` instead of `YYYY` for formatting years using [format provided] to the input [input provided]; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
	* @throws use `yy` instead of `YY` for formatting years using [format provided] to the input [input provided]; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
	* @throws use `d` instead of `D` for formatting days of the month using [format provided] to the input [input provided]; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
	* @throws use `dd` instead of `DD` for formatting days of the month using [format provided] to the input [input provided]; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
	* @throws format string contains an unescaped latin alphabet character
	*
	* @example
	* // Represent 11 February 2014 in middle-endian format:
	* const result = format(new Date(2014, 1, 11), 'MM/dd/yyyy')
	* //=> '02/11/2014'
	*
	* @example
	* // Represent 2 July 2014 in Esperanto:
	* import { eoLocale } from 'date-fns/locale/eo'
	* const result = format(new Date(2014, 6, 2), "do 'de' MMMM yyyy", {
	*   locale: eoLocale
	* })
	* //=> '2-a de julio 2014'
	*
	* @example
	* // Escape string by single quote characters:
	* const result = format(new Date(2014, 6, 2, 15), "h 'o''clock'")
	* //=> "3 o'clock"
	*/
	function format(date, formatStr, options) {
		const defaultOptions = getDefaultOptions();
		const locale = options?.locale ?? defaultOptions.locale ?? enUS;
		const firstWeekContainsDate = options?.firstWeekContainsDate ?? options?.locale?.options?.firstWeekContainsDate ?? defaultOptions.firstWeekContainsDate ?? defaultOptions.locale?.options?.firstWeekContainsDate ?? 1;
		const weekStartsOn = options?.weekStartsOn ?? options?.locale?.options?.weekStartsOn ?? defaultOptions.weekStartsOn ?? defaultOptions.locale?.options?.weekStartsOn ?? 0;
		const originalDate = toDate(date, options?.in);
		if (!isValid(originalDate)) throw new RangeError("Invalid time value");
		let parts = formatStr.match(longFormattingTokensRegExp).map((substring) => {
			const firstCharacter = substring[0];
			if (firstCharacter === "p" || firstCharacter === "P") {
				const longFormatter = longFormatters[firstCharacter];
				return longFormatter(substring, locale.formatLong);
			}
			return substring;
		}).join("").match(formattingTokensRegExp).map((substring) => {
			if (substring === "''") return {
				isToken: false,
				value: "'"
			};
			const firstCharacter = substring[0];
			if (firstCharacter === "'") return {
				isToken: false,
				value: cleanEscapedString(substring)
			};
			if (formatters[firstCharacter]) return {
				isToken: true,
				value: substring
			};
			if (firstCharacter.match(unescapedLatinCharacterRegExp)) throw new RangeError("Format string contains an unescaped latin alphabet character `" + firstCharacter + "`");
			return {
				isToken: false,
				value: substring
			};
		});
		if (locale.localize.preprocessor) parts = locale.localize.preprocessor(originalDate, parts);
		const formatterOptions = {
			firstWeekContainsDate,
			weekStartsOn,
			locale
		};
		return parts.map((part) => {
			if (!part.isToken) return part.value;
			const token = part.value;
			if (!options?.useAdditionalWeekYearTokens && isProtectedWeekYearToken(token) || !options?.useAdditionalDayOfYearTokens && isProtectedDayOfYearToken(token)) warnOrThrowProtectedError(token, formatStr, String(date));
			const formatter = formatters[token[0]];
			return formatter(originalDate, token, locale.localize, formatterOptions);
		}).join("");
	}
	function cleanEscapedString(input) {
		const matched = input.match(escapedStringRegExp);
		if (!matched) return input;
		return matched[1].replace(doubleQuoteRegExp, "'");
	}
	//#endregion
	//#region src/Generator/NodeGenerators/substitutionRefGenerators.ts
	var substitutionRefGenerators = createNodeGenerators("SubstitutionRef", (generatorState, node) => {
		const substitutionDef = generatorState.substitutionResolver.resolveSubstitution(generatorState, node);
		const replacementText = generatorState.getChildrenText(() => {
			if (substitutionDef.children.length < 1) return;
			generatorState.visitNodes(substitutionDef.children[0].children);
		});
		switch (substitutionDef.directive) {
			case "image": {
				const imgInfo = getImageInfo(generatorState, substitutionDef);
				if (!imgInfo.attrs.has("alt")) imgInfo.attrs.set("alt", node.textContent);
				const imgTag = createImgTagHtml(imgInfo);
				generatorState.writeText(imgTag);
				break;
			}
			case "replace":
				generatorState.writeText(replacementText);
				break;
			case "unicode":
				generatorState.useUnicodeConversion(() => {
					generatorState.writeText(replacementText);
				});
				break;
			case "date": {
				const dateStr = format(/* @__PURE__ */ new Date(), replacementText || generatorState.opts.substitutionDateFormat);
				generatorState.writeText(dateStr);
				break;
			}
			default: throw new RstGeneratorError(generatorState, substitutionDef, "Unhandled directive");
		}
	}, (generatorState, node) => {
		const substitutionDef = generatorState.substitutionResolver.resolveSubstitution(generatorState, node);
		const replacementText = generatorState.getChildrenText(() => {
			if (substitutionDef.children.length < 1) return;
			generatorState.visitNodes(substitutionDef.children[0].children);
		});
		switch (substitutionDef.directive) {
			case "image": {
				const imgInfo = getImageInfo(generatorState, substitutionDef);
				if (!imgInfo.attrs.has("alt")) imgInfo.attrs.set("alt", node.textContent);
				const imgTag = createImgTagMd(imgInfo);
				generatorState.writeText(imgTag);
				break;
			}
			case "replace":
				generatorState.writeText(replacementText);
				break;
			case "unicode":
				generatorState.useUnicodeConversion(() => {
					generatorState.writeText(replacementText);
				});
				break;
			case "date": {
				const dateStr = format(/* @__PURE__ */ new Date(), replacementText || generatorState.opts.substitutionDateFormat);
				generatorState.writeText(dateStr);
				break;
			}
			default: throw new RstGeneratorError(generatorState, substitutionDef, "Unhandled directive");
		}
	});
	//#endregion
	//#region src/Generator/NodeGenerators/textGenerators.ts
	var textGenerators = createNodeGenerators("Text", (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(sanitizeHtml(node.textContent));
	}, (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(sanitizeHtml(node.textContent));
	});
	var emphasisGenerators = createNodeGenerators("Emphasis", (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(`<em>${sanitizeHtml(node.textContent)}</em>`);
	}, (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(`*${sanitizeHtml(node.textContent)}*`);
	});
	var strongEmphasisGenerators = createNodeGenerators("StrongEmphasis", (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(`<strong>${sanitizeHtml(node.textContent)}</strong>`);
	}, (generatorState, node) => {
		generatorState.writeTextWithLinePrefix(`**${sanitizeHtml(node.textContent)}**`);
	});
	var inlineLiteralGenerators = createNodeGenerators("InlineLiteral", (generatorState, node) => {
		generatorState.writeText(`<span class="${generatorState.opts.htmlClass.literalInline}">${sanitizeHtml(node.textContent)}</span>`);
	}, (generatorState, node) => {
		generatorState.writeText(`\`${node.textContent}\``);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/transitionGenerators.ts
	var transitionGenerators = createNodeGenerators("Transition", (generatorState, node) => {
		generatorState.writeLineHtmlTag("hr", node);
	}, (generatorState) => {
		generatorState.writeLine("---");
	});
	//#endregion
	//#region src/Generator/NodeGenerators/citationRefGenerators.ts
	var citationRefGenerators = createNodeGenerators("CitationRef", (generatorState, node) => {
		const refId = generatorState.htmlAttrResolver.getNodeHtmlId(node);
		const targetDef = generatorState.resolveCitationDef(node);
		const targetDefUrl = generatorState.resolveNodeToUrl(targetDef);
		generatorState.writeTextWithLinePrefix(`<a href="${targetDefUrl}" id="${refId}" class="${generatorState.opts.htmlClass.citationRef}">${sanitizeHtml(node.textContent)}</a>`);
	}, (generatorState, node) => {
		const label = node.nthOfType;
		generatorState.writeTextWithLinePrefix(`[^${label}]`);
	});
	//#endregion
	//#region src/Generator/NodeGenerators/footnoteRefGenerators.ts
	var footnoteRefGenerators = createNodeGenerators("FootnoteRef", (generatorState, node) => {
		const targetDef = generatorState.resolveFootnoteDef(node);
		const targetDefUrl = generatorState.resolveNodeToUrl(targetDef);
		const refId = generatorState.htmlAttrResolver.getNodeHtmlId(node);
		const refLabel = generatorState.resolveFootnoteRefLabel(node);
		generatorState.writeTextWithLinePrefix(`<a href="${targetDefUrl}" id="${refId}" class="${generatorState.opts.htmlClass.footnoteRef}">${refLabel}</a>`);
	}, (generatorState, node) => {
		const refLabel = generatorState.resolveFootnoteRefLabel(node);
		generatorState.writeTextWithLinePrefix(`[^${refLabel}]`);
	});
	//#endregion
	//#region src/Defaults.ts
	var nodeParsers = [
		directiveParser,
		footnoteDefGroupParser,
		citationGroupParser,
		substitutionDefParser,
		hyperlinkTargetParser,
		commentParser,
		bulletListParser,
		enumeratedListParser,
		fieldListParser,
		optionListParser,
		definitionListParser,
		literalBlockParser,
		lineBlockParser,
		blockquoteAttributionParser,
		blockquoteParser,
		doctestBlockParser,
		tableGridParser,
		tableSimpleParser,
		sectionParser,
		transitionParser,
		paragraphParser
	];
	var htmlNodeGenerators = [
		documentGenerators.htmlGenerator,
		sectionGenerators.htmlGenerator,
		transitionGenerators.htmlGenerator,
		paragraphGenerators.htmlGenerator,
		bulletListGenerators.htmlGenerator,
		bulletListItemGenerators.htmlGenerator,
		enumeratedListGenerators.htmlGenerator,
		definitionListGenerators.htmlGenerator,
		definitionListItemGenerators.htmlGenerator,
		fieldListGenerators.htmlGenerator,
		fieldListItemGenerators.htmlGenerator,
		optionListGenerators.htmlGenerator,
		optionListItemGenerators.htmlGenerator,
		literalBlockGenerators.htmlGenerator,
		lineBlockGenerators.htmlGenerator,
		lineBlockLineGenerators.htmlGenerator,
		blockquoteGenerators.htmlGenerator,
		blockquoteAttributonGenerators.htmlGenerator,
		docTestBlockGenerators.htmlGenerator,
		tableGenerators.htmlGenerator,
		tableRowGenerators.htmlGenerator,
		tableCellGenerators.htmlGenerator,
		footnoteDefGenerators.htmlGenerator,
		footnoteDefGroupGenerators.htmlGenerator,
		citationDefGenerators.htmlGenerator,
		citationDefGroupGenerators.htmlGenerator,
		hyperlinkTargetGenerators.htmlGenerator,
		substitutionDefGenerators.htmlGenerator,
		commentGenerators.htmlGenerator,
		textGenerators.htmlGenerator,
		strongEmphasisGenerators.htmlGenerator,
		emphasisGenerators.htmlGenerator,
		inlineLiteralGenerators.htmlGenerator,
		substitutionRefGenerators.htmlGenerator,
		inlineInternalTargetGenerators.htmlGenerator,
		footnoteRefGenerators.htmlGenerator,
		citationRefGenerators.htmlGenerator,
		hyperlinkRefGenerators.htmlGenerator
	];
	var mdNodeGenerators = [
		documentGenerators.mdGenerator,
		sectionGenerators.mdGenerator,
		transitionGenerators.mdGenerator,
		paragraphGenerators.mdGenerator,
		bulletListGenerators.mdGenerator,
		bulletListItemGenerators.mdGenerator,
		enumeratedListGenerators.mdGenerator,
		definitionListGenerators.mdGenerator,
		definitionListItemGenerators.mdGenerator,
		fieldListGenerators.mdGenerator,
		fieldListItemGenerators.mdGenerator,
		optionListGenerators.mdGenerator,
		optionListItemGenerators.mdGenerator,
		literalBlockGenerators.mdGenerator,
		lineBlockGenerators.mdGenerator,
		lineBlockLineGenerators.mdGenerator,
		blockquoteGenerators.mdGenerator,
		blockquoteAttributonGenerators.mdGenerator,
		docTestBlockGenerators.mdGenerator,
		tableGenerators.mdGenerator,
		tableRowGenerators.mdGenerator,
		tableCellGenerators.mdGenerator,
		footnoteDefGenerators.mdGenerator,
		footnoteDefGroupGenerators.mdGenerator,
		citationDefGenerators.mdGenerator,
		citationDefGroupGenerators.mdGenerator,
		hyperlinkTargetGenerators.mdGenerator,
		substitutionDefGenerators.mdGenerator,
		commentGenerators.mdGenerator,
		textGenerators.mdGenerator,
		strongEmphasisGenerators.mdGenerator,
		emphasisGenerators.mdGenerator,
		inlineLiteralGenerators.mdGenerator,
		substitutionRefGenerators.mdGenerator,
		inlineInternalTargetGenerators.mdGenerator,
		footnoteRefGenerators.mdGenerator,
		citationRefGenerators.mdGenerator,
		hyperlinkRefGenerators.mdGenerator
	];
	var htmlPlugins = [
		admonitionDirectivePlugins.htmlPlugin,
		centeredDirectivePlugins.htmlPlugin,
		codePlugins.htmlPlugin,
		containerDirectivePlugins.htmlPlugin,
		contentsDirectivePlugins.htmlPlugin,
		htmlClassDirectivePlugins.htmlPlugin,
		imageDirectivePlugins.htmlPlugin,
		interpretedTextPlugins.htmlPlugin,
		jsDomainPlugins.htmlPlugin,
		mathPlugins.htmlPlugin,
		metaDirectivePlugins.htmlPlugin,
		onlyDirectivePlugin,
		pepRfcInterpretedTextPlugins.htmlPlugin,
		rawTextPlugins.htmlPlugin,
		rubricDirectivePlugin.htmlPlugin,
		tableDirectivePlugin.htmlPlugin,
		tabsDirectivePlugins.htmlPlugin,
		tocTreeDirectivePlugins.htmlPlugin,
		videoDirectivePlugins.htmlPlugin
	];
	var mdPlugins = [
		admonitionDirectivePlugins.mdPlugin,
		centeredDirectivePlugins.mdPlugin,
		codePlugins.mdPlugin,
		containerDirectivePlugins.mdPlugin,
		contentsDirectivePlugins.mdPlugin,
		htmlClassDirectivePlugins.mdPlugin,
		imageDirectivePlugins.mdPlugin,
		interpretedTextPlugins.mdPlugin,
		jsDomainPlugins.mdPlugin,
		mathPlugins.mdPlugin,
		metaDirectivePlugins.mdPlugin,
		onlyDirectivePlugin,
		pepRfcInterpretedTextPlugins.mdPlugin,
		rawTextPlugins.mdPlugin,
		rubricDirectivePlugin.mdPlugin,
		tableDirectivePlugin.mdPlugin,
		tabsDirectivePlugins.mdPlugin,
		tocTreeDirectivePlugins.mdPlugin,
		videoDirectivePlugins.mdPlugin
	];
	//#endregion
	//#region src/RstCompiler.ts
	var RstCompiler = class {
		nodeParsers = [...nodeParsers];
		nodeGenerators = /* @__PURE__ */ new Map();
		directiveGenerators = /* @__PURE__ */ new Map();
		interpretedTextGenerators = /* @__PURE__ */ new Map();
		plugins = new Array();
		_outputWarnings = new Array();
		_outputErrors = new Array();
		useNodeParser(parser) {
			this.nodeParsers.unshift(parser);
		}
		useNodeGenerator(generator) {
			this.nodeGenerators.set(generator.nodeType, generator);
		}
		useDirectiveGenerator(generator) {
			for (const directive of generator.directives) this.directiveGenerators.set(directive.toLowerCase(), generator);
		}
		useInterpretedTextGenerator(generator) {
			for (const role of generator.roles) this.interpretedTextGenerators.set(role.toLowerCase(), generator);
		}
		usePlugin(plugin) {
			this.plugins.push(plugin);
			plugin.onInstall?.(this);
		}
		notifyWarning(text) {
			this._outputWarnings.push(text);
		}
		notifyError(text) {
			this._outputErrors.push(text);
		}
		clearNotifications() {
			this._outputWarnings.length = 0;
			this._outputErrors.length = 0;
		}
		get outputWarnings() {
			return this._outputWarnings;
		}
		get outputErrors() {
			return this._outputErrors;
		}
		consoleLogProblems(opts) {
			if (!opts?.disableWarnings) for (const warning of this.outputWarnings) console.warn(warning);
			if (!opts?.disableErrors) for (const error of this.outputErrors) console.error(error);
		}
		parse(input, parserOptions) {
			this.clearNotifications();
			const opts = createDefaultParserOptions(parserOptions);
			for (const plugin of this.plugins) plugin.onBeforeParse?.(opts);
			if (opts.epilog) input += `\n\n${opts.epilog}`;
			const parserOutput = new RstParserState(opts, tokenizeInput(input), this).parserOutput;
			for (const plugin of this.plugins) plugin.onParse?.(parserOutput);
			this.consoleLogProblems(opts);
			return parserOutput;
		}
		parseJson(rootJson, parserOptions) {
			this.clearNotifications();
			const opts = createDefaultParserOptions(parserOptions);
			for (const plugin of this.plugins) plugin.onBeforeParse?.(opts);
			const root = new RstNodeRegistrar().reviveRstNodeFromJson(rootJson);
			if (!(root instanceof RstDocument)) throw new Error("Failed to parseJson");
			const parserOutput = this.createParserOutput(root);
			for (const plugin of this.plugins) plugin.onParse?.(parserOutput);
			this.consoleLogProblems(opts);
			return parserOutput;
		}
		generate(generatorInput, generatorOptions) {
			this.clearNotifications();
			const opts = createDefaultGeneratorOptions(generatorOptions);
			for (const plugin of this.plugins) plugin.onBeforeGenerate?.(opts);
			const generatorOutput = new RstGeneratorState(opts, generatorInput, this).generatorOutput;
			for (const plugin of this.plugins) plugin.onGenerate?.(generatorOutput);
			this.consoleLogProblems(generatorOptions);
			return generatorOutput;
		}
		createParserOutput(root) {
			const htmlAttrResolver = new HtmlAttrResolver();
			return {
				root,
				htmlAttrResolver,
				substitutionResolver: new SubstitutionResolver(root.findAllChildren("SubstitutionDef")),
				simpleNameResolver: new SimpleNameResolver(this, htmlAttrResolver, root)
			};
		}
		compile(input, parserOptions, generatorOptions) {
			const parserOutput = typeof input === "string" ? this.parse(input, parserOptions) : input;
			const basePath = "/";
			const docPath = "index";
			const generatorInput = {
				basePath,
				currentDocPath: docPath,
				docs: [{
					docPath,
					parserOutput
				}]
			};
			return this.generate(generatorInput, generatorOptions);
		}
	};
	var RstToHtmlCompiler = class extends RstCompiler {
		constructor() {
			super();
			for (const generator of htmlNodeGenerators) this.useNodeGenerator(generator);
			for (const plugin of htmlPlugins) this.usePlugin(plugin);
		}
	};
	var RstToMdCompiler = class extends RstCompiler {
		constructor() {
			super();
			for (const generator of mdNodeGenerators) this.useNodeGenerator(generator);
			for (const plugin of mdPlugins) this.usePlugin(plugin);
		}
	};
	//#endregion
	exports.HtmlAttrResolver = HtmlAttrResolver;
	exports.RstBlockquote = RstBlockquote;
	exports.RstBlockquoteAttribution = RstBlockquoteAttribution;
	exports.RstBulletList = RstBulletList;
	exports.RstBulletListItem = RstBulletListItem;
	exports.RstCitationDef = RstCitationDef;
	exports.RstCitationDefGroup = RstCitationDefGroup;
	exports.RstCitationRef = RstCitationRef;
	exports.RstComment = RstComment;
	exports.RstCompiler = RstCompiler;
	exports.RstDefinitionList = RstDefinitionList;
	exports.RstDefinitionListItem = RstDefinitionListItem;
	exports.RstDirective = RstDirective;
	exports.RstDoctestBlock = RstDoctestBlock;
	exports.RstDocument = RstDocument;
	exports.RstEmphasis = RstEmphasis;
	exports.RstEnumeratedList = RstEnumeratedList;
	exports.RstFieldList = RstFieldList;
	exports.RstFieldListItem = RstFieldListItem;
	exports.RstFootnoteDef = RstFootnoteDef;
	exports.RstFootnoteDefGroup = RstFootnoteDefGroup;
	exports.RstFootnoteRef = RstFootnoteRef;
	exports.RstGeneratorError = RstGeneratorError;
	exports.RstGeneratorState = RstGeneratorState;
	exports.RstHyperlinkRef = RstHyperlinkRef;
	exports.RstHyperlinkTarget = RstHyperlinkTarget;
	exports.RstInlineInternalTarget = RstInlineInternalTarget;
	exports.RstInlineLiteral = RstInlineLiteral;
	exports.RstInterpretedText = RstInterpretedText;
	exports.RstLineBlock = RstLineBlock;
	exports.RstLineBlockLine = RstLineBlockLine;
	exports.RstLiteralBlock = RstLiteralBlock;
	exports.RstNode = RstNode;
	exports.RstNodeRegistrar = RstNodeRegistrar;
	exports.RstOptionList = RstOptionList;
	exports.RstOptionListItem = RstOptionListItem;
	exports.RstParagraph = RstParagraph;
	exports.RstParserError = RstParserError;
	exports.RstParserState = RstParserState;
	exports.RstSection = RstSection;
	exports.RstStrongEmphasis = RstStrongEmphasis;
	exports.RstSubstitutionDef = RstSubstitutionDef;
	exports.RstSubstitutionRef = RstSubstitutionRef;
	exports.RstTable = RstTable;
	exports.RstTableCell = RstTableCell;
	exports.RstTableRow = RstTableRow;
	exports.RstText = RstText;
	exports.RstToHtmlCompiler = RstToHtmlCompiler;
	exports.RstToMdCompiler = RstToMdCompiler;
	exports.RstTransition = RstTransition;
	exports.SimpleNameResolver = SimpleNameResolver;
	exports.SubstitutionResolver = SubstitutionResolver;
	exports.createDefaultGeneratorOptions = createDefaultGeneratorOptions;
	exports.createDefaultParserOptions = createDefaultParserOptions;
	exports.createDirectiveGenerators = createDirectiveGenerators;
	exports.createInterpretedTextGenerators = createInterpretedTextGenerators;
	exports.createNodeGenerators = createNodeGenerators;
	exports.createRstCompilerPlugins = createRstCompilerPlugins;
});

//# sourceMappingURL=index.umd.cjs.map