
## Funktion:
- X, Y sind Mengen:
- Funktion f von X nach Y ordnet jedem x ∈ X ein eindeutiges y ∈  Y zu
- ${}f : Definitionsmenge \to Zielmenge{}$
- X = Definitionsmenge
- Y = Zielmenge, wird Zugewiesen
- ### Wertemenge:
	- Im (Bildmenge) f = {y ∈ Y | es gibt ein x ∈  X mit f(x)= y }
	- alle Werte, die f tatsächlich trifft, Im ⊂  Y
	- Schreibweise: 𝑓 ∶ 𝑋 → 𝑌, 𝑥 ↦ 𝑓(𝑥)
- ### Injektiv:
	- = eineindeutig
	- es gibt kein y mit 2 x Werten(𝑥1, 𝑥2 ∈ 𝑋 mit 𝑥1 ≠ 𝑥2 stets 𝑓(𝑥1) ≠ 𝑓(𝑥2) )
- ### Surjektiv:
	- wenn Wertemenge v. f mit Zielmenge übereinstimmt
	- jedes y ∈ Y hat ein x ∈ X mit f(x) = y
- ### Bijektiv:
	- wenn f sowohl injektiv als auch surjektiv
	- Umkehrfunktionen

## Umkehrfunktion:
- f: X-> Y hat eine Funktion g: Y -> X. Für alle 𝑥 ∈ 𝑋 und alle 𝑦 ∈ 𝑌 gilt:
		  $$
		   f(g(y))= y \\
		   g(f(x)) = x
		  $$
- => g ist eindeutig bestimmt (durch Bijektivität) 
- Schreibweise:
- 
  $$
   g = f^{-1}
  $$
  ### Urbildfunktion:
	- wenn f nicht bijektiv:
	- ${f^{-1}(y)} {}$ = { 𝑥 ∈ 𝑋 | 𝑓(𝑥) = 𝑦 }
	- = "Menge d. X Werte, die einen oder mehrere y-Werte treffen"

## Regeln:
- ![[Höhere-Mathe-1_Skript_Hoehere-Mathe-1-HM1-Vorkursskript.pdf#page=20&rect=176,125,496,246|Höhere-Mathe-1_Skript_Hoehere-Mathe-1-HM1-Vorkursskript, p.16]]
## Einschränkung u. Fortsetzung:
- ![[Höhere-Mathe-1_Skript_Hoehere-Mathe-1-HM1-Vorkursskript.pdf#page=21&rect=125,627,452,713|Höhere-Mathe-1_Skript_Hoehere-Mathe-1-HM1-Vorkursskript, p.17]]
## Komposition:
- Hintereinanderausführung
-  f ∶ 𝑋 → 𝑌 und 𝑔 ∶ 𝑌 → 𝑍 
- 𝑔 ∘ 𝑓 ∶ 𝑋 → 𝑍, 𝑥 ↦ 𝑔(𝑓(𝑥))