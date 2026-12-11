#Mathe #Zusammenfassung 

# Allgemeine Definition:
- m, n ${}\in{}$ Z
- $$
\sum_{i=m} ^{n} a_{k} = a_{m} + a_{m+1} + a_{m+2}+ \dots + a_{n}
$$
- ## geometrische Summe:
	- Summe erster Glieder geometrischer Reihe, die durch festen Faktor q unterscheidet
	- 
$$
\sum_{k=i}^{n} q^{k}
$$

# Häufige Summen:
$$
\sum_{k=1}^{n} k = \frac{n(n+1)}{2} \\
\sum_{k=1}^{n} k^{2} = \frac{n(n+1)(2n+1)}{6} \\
\sum_{k=1}^{n} k^{3} = \left( \frac{n(n+1)}{2} \right)^{2}
$$

# Rechenregeln
## Indexverschiebung
- Verschiebt die Läufervariable k ohne die Summe zu verändern
- Neue Summe (um l verschoben) (${}a_{k}{}$ = allgemeiner Term, der von k Abhängt)
$$
\sum_{k=m+l}^{n+l} a_{k-l} 
$$
## Additivität:
- Auseinanderziehen v. Addierten Summen
- 
$$
\sum_{k=m}^{n} (a_{k}+b_{k}) = \sum_{k=m}^{n} a_{k} + \sum_{k=m}^{n} b_{k}
$$

## Multiplikativität:
- Faktoren lassen sich rausziehen
- $$ \sum_{k=m}^{n} c * a_{k} = c * \sum_{k=m}^{n} a_{k} $$

## Teleskopsumme:
- Differenzen v. mittleren Summen, die sich gegenseitig "auslöschen", Enden bleiben übrig
- 
$$
\sum_{k=m}^{n} (a_{k}-a_{k+1}) = a_{m}-a_{n+1}
$$

## Summierung d. Konstante 1:
$$
\sum_{k=m}^{n} 1 = n-m+1
$$
## Rückwärtssummieren:
- Aufsummierung in umgekehrter Reihenfolge
- Sinnvoll bei: Symetrien v. Spiegelverkehrten Summen, Änderung d. Laufrichtung
- 
$$
\sum_{k=m}^{n} a_{k} = \sum_{k=m}^{n} a_{n+m-k}

$$
## Aufteilen d. Summe
$$
t\in \mathrm{Z}, m ≤ t ≤ n \\
\sum_{k=m}^{n} a_{k}=\sum_{k=m}^{t} a_{k} + \sum_{k=t+1}^{n} a_{k}
$$


# Geometrische Summenformel:
- bei geometrischen Summen(wenn k=0)
$$
\sum_{k=0}^{n} q^{k} = \frac{1-q^{n+1}}{1-q} = \frac{q^{n+1}-1}{q-1}
$$
- allgemein (k = m):
- 
$$
 \sum_{k=m}^{n} q^{k} = q^{m} \sum_{k=0}^{n-m} q^{k}
$$

# Doppelsummen:
- ${}a_{jk}{}$ = Summenterm, von j u. k abhängig
- 1 ≤j≤k≤n
- Vorteil: innere Summe läuft nur über Index j, k ist eine Konstante -> kann aus der Summe gezogen werden
- 
$$
\sum_{j=1}^{n}\sum_{k=j}^{n} a_{jk} = \sum_{k=1}^{n}\sum_{j=1}^{k} a_{jk}
$$


