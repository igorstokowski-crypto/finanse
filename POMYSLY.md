# Pomysły na później

## APK na Androida (odłożone)
Ma sens tylko z funkcjami, których nie da strona zainstalowana z Chrome:
1. Wydatki z powiadomień banku: czytane na telefonie, tylko z wybranych aplikacji, treść nigdzie nie wychodzi.
2. Blokada odciskiem palca przy otwieraniu.
3. Później widżet „zostało na ten tydzień”.

Do sprawdzenia i przygotowania:
- po jednym przykładzie powiadomienia z każdego banku, z zamazanymi numerami (musi mieć kwotę i sklep),
- logowanie Google: nie działa w zwykłym WebView, potrzebna karta Chrome (TWA) albo logowanie natywne,
- TWA wymaga pliku assetlinks.json w głównym katalogu domeny, czyli osobnego repo ze stroną użytkownika,
- budowanie wymaga Android SDK (dl.google.com), klucz podpisu poza repo,
- instalacja spoza sklepu: ręczna zgoda na dostęp do powiadomień, ręczne aktualizacje APK.

## Inne
- blokada aplikacji PIN-em lub odciskiem w wersji przeglądarkowej,
- krótkie podsumowanie miesiąca.
