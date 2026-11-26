# heise_agentic_ki

## Repo
https://github.com/rstropek/2026-ai-agents-classroom

## Function Tools für agentische KI-Systeme entwickeln  (Tag 1 / 12.11.2026)
KI-Agents lösen Aufgaben eigenständig und erweitern die Möglichkeiten von KI-Modellen. Lerne sie zu konzipieren, implementieren und parametrisieren.

Function Tools verändern die Art, wie KI-Systeme mit ihrer Umgebung interagieren. Statt nur Text zu generieren, können KI-Modelle durch Function Tools konkrete Aktionen ausführen, von Datenbankabfragen bis hin zu API-Aufrufen. Das ermöglicht es, Agenten zu entwickeln, die selbstständig Aufgaben lösen und komplexe Workflows abarbeiten. Der Fokus dieser Session liegt auf praxisnahen Codebeispielen, die du gemeinsam mit unserem Experten in TypeScript mit der OpenAI API entwickelst.

Neben der praktischen Entwicklung behandelt unser Experte wichtige Sicherheitsaspekte und bewährte Praktiken für den Produktionseinsatz. Du erfährst, wie Structured Output die Zuverlässigkeit deiner Function Tools erhöht, wie du häufige Fallstricke bei der Implementierung vermeidest sowie vorgefertigte Function Tools und Programmatic Tool Calling einsetzt. Besonderes Augenmerk gilt der Parametrisierung von Funktionen, um eine gute Zusammenarbeit zwischen Function Tools und KI-Modell zu ermöglichen.

Für die Beispiele nutzt unser Experte die GPT-Modelle von OpenAI, er geht jedoch auch auf andere Frontier- und Open Weight-Modelle ein, damit du das Gezeigte auch mit diesen umsetzen kannst.

Lernziele
- Du verstehst das Konzept der Function Tools und deren Rolle in agentischen KI-Systemen.
- Du lernst eigene Function Tools mit strukturiertem Output in TypeScript zu entwickeln und einzubinden.
- Du kennst bewährte Methoden für das Design und die Parametrisierung von Function Tools für den Praxiseinsatz und kannst vorgefertigte Function Tools einordnen und anwenden, etwa Shell, Computer use, Apply Patch und Code Interpreter.

### Inhalt

Chat = Prompt

Agent = Prompt & Tool-Descr.
- interagiert mit LLM 
- zeigt dem LLM die Tools
- führt bekannte Tools aus

LLM = Hirn
- empfängt Text - schickt Text - kann selber nichts tun, nur anweisen oder fragen
- steuert aber den Agent

Tools
- läuft immer auf der Agent-Seite
- wird durch LLM parametrisiert

Problem: 
- Wenig bis keine Kontrolle des LLM
- LLMs machen Fehler
- Codex, ClaudeCode, etc. haben dafür Sicherheitselemente um nur erlaubte Tools aufzurufen

Vorteile OpenRouter:
- OR übersetzt in verschiedenen LLMs

Alternativen, wie LiteLLM als lokale Alternative

### 01-SDK
ToolCalls und das ResultSet werden an das LLM zurückgeschickt - und werden so mit bezahlt!
Wichtig ist also das Design, wie beschreibe ich nicht zuviel und nicht zuwenig, wie designe ich meine Tools

Cached Inputs sind billiger, greifen aber nur, wenn der Beginn der Nachricht bit-identisch zur gecached Nachricht passt.

### 04-Chat-Templates
Jedes LLM spricht ein eigenes Protokoll - GPT-OSS nutzt Harmony (github)   
Huggingface führt fúr viele Modelle (nur freigegebene) eine übersicht:   
https://huggingface.co/openai/gpt-oss-20b/blob/main/chat_template.jinja

Im Beispiel sieht man die übersetzung in GPT-OSS und Qwen

Manche Orovider erlauben es, den Prompt in LLm direkt mitzugeben

### 06-Calling-APIs
Mdoelle verarbeiten mehrere Calls parallel, oder eben nicht. Effiziente Modelle verarbeiten mehrere unabhángige Calls parallel, und sparen damit Requests, Zeit und Tokens.  
Um tatsächliche Kosten abschätzen zu kónnen, muss man mit echten Beispielen testen.  
Vergleich https://artificialanalysis.ai/ -> Faible das schlaueste Modell, aber auch eins der teuersten

Mastra = AgentSDK 
Vorteil: einfacher, üversichtlicher, Fehlerhadling mit LLM macht SDK, kann mit Integration auch Gesprächsverlauf für später speichern, ...
NAchteil: Abstraktion schränkt ein


### 07-Structured-Forms
Mit strukturierten Responses kann ich eine (JSON) Struktur vorgeben, mit der ich meine Form/UI updaten kann   
Durch die Nutzung von Structured Forms werden auch die Antworten des LLM beschränkt und damit Halluzinationen eingeschränkt, ausser der Input passt zum Beispiel gar nicht zur Form  
JEV als System-One-Model hilft unpassende Anfragen rauszuwerfen und damit Geld zu sparen - SysOne Modells sind unfassbar schnell und vor allem billig - kategorisieren aber nur
SysOne Modelle können auch Beleidigungen, PromopInjections filtern - um móglichst nur die Daten ans LLM zu schicken, die man auch wirklich verarbeiten will

### 08-Programmatic-Tool-Calling
LLM generiert ein eigenes Programm um die immergleichen Tool-Calls und greift erst wieder ein, wenn alle Antworten da sind. Auf die Art soll die Anzahl der Tokens reduziert werden.
Im direkten Call sind weniger Requests, weil er parallisiert. Der generierte Code in JS optimimiert dafür die Output Tokens
Grafischer Ablauf dazu in storyboard.md


## KI-Agenten verbinden – Model Context Protocol (MCP) und Skills (Tag 2 / 19.11.2026)
MCP regelt den Datenaustausch zwischen KI-Modellen und externen Datenquellen. Lerne mit dem stdio-Protokoll eine einfache Kommunikation umzusetzen.

In der zweiten Session unseres Classrooms dreht sich alles um das Model Context Protocol, das als standardisierte Schnittstelle für KI-Agenten und Tools dient. Du erhältst eine fundierte Einführung in die Grundlagen von MCP und lernst die wichtigsten Konzepte und Anwendungsbereiche kennen. Dabei geht unser Experte darauf ein, wie MCP mit CLIs und Skills zusammenhängt. Bezüglich MCP liegt der Schwerpunkt im ersten Schritt auf dem stdio-Protokoll, das eine einfach umzusetzende Kommunikation zwischen Agenten und KI-Modell ermöglicht.

Anhand praxisnaher Beispiele stellt unser Experte sowohl bestehende MCP-Server als auch selbst entwickelte Implementierungen vor. Dabei demonstriert er Schritt für Schritt, wie du eigene Function Tools über MCP verfügbar machst und welche Besonderheiten du bei der Implementierung beachten solltest.
Lernziele
- Du verstehst die Grundlagen und Zielsetzung des Model Context Protocols (MCP) und kennst den Anwendungsbereich von MCP-Apps.
- Du kannst CLI+Skill dem Model Context Protocol gegenüberstellen und kennst die Funktionsweise und Einsatzmöglichkeiten des stdio-Protokolls in agentischen Systemen.
- Du kannst eigene MCP-Server implementieren und Function Tools über MCP bereitstellen. 

Programm
- Grundlagen und Ziele des Model Context Protocol
- Abgrenzung von MCP gegenüber CLIs
- Das stdio-Protokoll
- Beispiele: Einsatz fertiger MCP-Server
- Entwicklung eines eigenen MCP-Servers mit stdio-Protokoll (TypeScript) 

### Inhalt

### 09-generic-tool-design
Tool Definition ist Text, jeder Texteingabe ergibt InputTokens - das wird teuer, weil es auch immer wieder eingelesen werden muss.  
Function Calls sind Text, den das Modell schreibt ... 
Spare ich an Anweisungen, macht das Modell Fehler.   

Design sollte also so sein, dass Token gespart werden, aber so genau, dass das Modell weiss, was es tun soll.

Wichtigste Frage:  
Tools nach Use-Case gestalten - für welchen Use-Case werden die User das Tool nutzen? Dafür muss ich aber die Use-Cases definieren (können)

Tool-Stages:   
1 All Tools: Problem. riesig, alles im Context  
1b Ich muss nicht nur die Funktion schreiben, sondern auch den Connector - ohne Funktion funktioniert aber auch der Connector nicht  
2 Nur die Tool-Namen werden úbergeben, der Agent sucht über den Namen und versucht die notwendige Funktion zu finden und die Tool-Beschreibung runterzuladen  
2a Verbessert 2, weil die Tools nicht nur über hoffentlich sprechende Namen findet  
2b Verbessert 2a, weil zusätzlich noch Classified wird (Jev & Co) - "Sag mir, ob das Tool für die Aufgabe relevant ist" und so werden weniger Metadaten und Nachladen geringer  
3 Es gibt nur genau die 3 Tools search, describe, call - vom Prinzip her, wie ein Call auf die API, der Agent sucht sich seinen Endpunkt selbst und führt ihn aus   
4 führt zu 10-bash-tools
### 10- bash-tools
Nutzt eine virtuelle bash über just-bash und damit ein programmatisches Tool, das in einer "Bash-Funktion" vorgegeben ist. Der Vorteil ist, dass LLM sehr, sehr gut auf Bash trainiert sind.

### MCP  -  Server
https://modelcontextprotocol.io
bedeutet Model Context Protocoll und erweitert die Agents um weitere Tools über definierte API in JSON-RPC
- hält verschiedene Tools   
- wird beim Agent registriert
- Agent kann so seine build-in Tools, als auch die MCP Tools genutzt werden

Kommunikation 
A) stdio - Agent schreibt auf StdIn und bekommt die Daten auf StdOut, MCP Server muss auf gleichem Host laufen, wird automatisch SubProcess des Agents und hat gleiche Rechte
B) HTTP (streamable) - MCP Server, kann sonstwo stehen, braucht aber eventuelle eine Authentifzierung, um für die Tools auf meine Daten zuzugreifen (Zugriff auf Mails, HomeAutomation, ...)







