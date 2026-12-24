# DRŽ

Lezení z vlastních očí na šesti skutečných skalách: **Adršpach, Hruboskalsko, Labák, Paklenica, Triglav a El Capitan**. Hraje se myší v prohlížeči, nic se neinstaluje.

![Hruboskalsko](obrazky/hruboskalsko.jpg)

![Paklenica](obrazky/paklenica.jpg)

## Jak se leze

| Ovládání | Co udělá |
|---|---|
| levé tlačítko | ruka na chyt (daleký skok: podrž a pusť) |
| pravé tlačítko | noha na stup |
| kraj obrazu | otočíš hlavu, dolů uvidíš nohy a hloubku |
| W A S D | přenese váhu |
| mezerník | zaber naplno |
| R | vyklepej ruce a vydýchej se |
| F | založ jištění a cvakni lano |
| C | magnézium (na písku se nesmí) |
| Shift | ukaž chyty kolem |

Leze se s lanem i sólo. Ruce docházejí, počasí se mění, občas přijde déšť a vždycky se 15 minut předem ohlásí. Nahoře čeká vrcholová knížka.

## Vlastní hlas

V menu vpravo nahoře je **Namluv hlášky**. Nahraj „Do háje!“ a ostatní, pak zvol **Uložit pro ostatní**. Stažený soubor `hlasy.json` nahraj do složky `data` místo toho, který tam je. Hlášky pak uslyší každý, kdo hru otevře.

## Spuštění u sebe

```
python3 -m http.server
```

Potom otevři http://localhost:8000. Hra potřebuje počítač s myší a prohlížeč s WebGL 2 (Chrome, Edge, Firefox, Safari).

## Technika

Čisté WebGL 2 a JavaScript bez knihoven a bez sestavování. Skála má výškovou mapu po centimetru, terén a letecké snímky jsou skutečné.

## Licence

Kód: MIT. Zvuky, snímky a těla mají své autory, viz [ZDROJE.md](ZDROJE.md).
