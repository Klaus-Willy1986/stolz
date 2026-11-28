# Cloud-Sicherung der st.o.lz Kasse einrichten

Die Kasse läuft immer zuerst offline auf dem Gerät. Die Cloud ist eine **automatische Sicherungskopie**
mit Login (E-Mail + Passwort) und **Zwei-Faktor-Code** (Authenticator-App). Ein Gerät sichert aktiv,
ein anderes Gerät kann daraus wiederherstellen. Es ist kein Live-Abgleich mehrerer Geräte.

Dafür braucht es ein kostenloses **Supabase**-Projekt. Das Konto legt Claudia (oder du für sie) selbst an.

## 1. Projekt anlegen
1. Auf supabase.com registrieren und ein neues Projekt anlegen.
2. Region **Frankfurt (eu-central-1)** wählen, damit die Daten in der EU liegen.
3. Ein sicheres Datenbank-Passwort vergeben und im Passwortmanager speichern.

## 2. Tabelle und Schutzregeln anlegen
Im Projekt links **SQL Editor** öffnen, den folgenden Block einfügen und ausführen:

```sql
create table public.kasse_backup (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  data jsonb not null,
  device text,
  updated_at timestamptz not null default now()
);

alter table public.kasse_backup enable row level security;

-- Zugriff nur für den eigenen Benutzer UND nur nach erfolgreicher Zwei-Faktor-Anmeldung (aal2)
create policy "Sicherung lesen" on public.kasse_backup for select to authenticated
  using ((select auth.uid()) = user_id and (select auth.jwt() ->> 'aal') = 'aal2');
create policy "Sicherung anlegen" on public.kasse_backup for insert to authenticated
  with check ((select auth.uid()) = user_id and (select auth.jwt() ->> 'aal') = 'aal2');
create policy "Sicherung ändern" on public.kasse_backup for update to authenticated
  using ((select auth.uid()) = user_id and (select auth.jwt() ->> 'aal') = 'aal2')
  with check ((select auth.uid()) = user_id and (select auth.jwt() ->> 'aal') = 'aal2');
```

## 3. Benutzer anlegen, Anmeldung absichern
1. **Authentication → Users → Add user**: E-Mail und ein langes Passwort eintragen, „Auto Confirm User“ anhaken.
2. **Authentication → Sign In / Providers**: Die Option, dass sich **neue Nutzer selbst registrieren dürfen, ausschalten**.
   So kann sich niemand sonst ein Konto anlegen.
3. Prüfen, dass unter den Multi-Faktor-Einstellungen **TOTP** aktiviert ist (ist meist Standard).

## 4. Adresse und Schlüssel kopieren
Unter **Project Settings → API** stehen:
- die **Project URL** (`https://….supabase.co`)
- der öffentliche Schlüssel (**anon** bzw. **publishable key**)

Der öffentliche Schlüssel ist dafür gedacht, in Apps zu stehen. Der **service_role / secret key** gehört **nie** in die Kasse.

## 5. In der Kasse anmelden
1. Kasse öffnen → **Abschluss → Einstellungen → Cloud**.
2. Adresse, Schlüssel, E-Mail und Passwort eintragen → **Anmelden**.
3. Beim ersten Mal erscheint ein **QR-Code**: mit einer Authenticator-App scannen (z. B. Google Authenticator,
   Microsoft Authenticator oder 2FAS) und den 6-stelligen Code eintragen.
4. Ab jetzt sichert die Kasse automatisch kurz nach jeder Änderung, sobald Netz da ist.
   Oben rechts steht „☁ gesichert 14:03“.

Auf einem zweiten Gerät (z. B. neues iPad): gleiche Schritte, dann **„Aus der Cloud wiederherstellen“**.

## Gut zu wissen
- **Nur ein Gerät sichert aktiv.** Hat ein anderes Gerät neuer gesichert, zeigt die Kasse „Konflikt“ und überschreibt nichts,
  bis man bewusst „Aus der Cloud wiederherstellen“ oder „Cloud überschreiben“ wählt.
- **Das Passwort wird nie gespeichert.** Auf dem Gerät liegen nur Adresse, öffentlicher Schlüssel und Anmelde-Token,
  getrennt von den Kassendaten (sie landen deshalb auch nicht in Backups).
- **Kostenloses Supabase pausiert** Projekte meines Wissens nach etwa einer Woche ohne Aktivität. Dann im Dashboard
  „Restore“ wählen. Vor einem Markt kurz vorher einmal die Kasse mit Netz öffnen.
- **Datenschutz:** Die Sicherung enthält auch Aufträge mit Kundennamen und Kontaktdaten. Für die Nutzung von Supabase
  sollte ein Auftragsverarbeitungsvertrag (DPA) abgeschlossen werden. Das geht im Supabase-Dashboard.
  Prüft das kurz mit eurer Datenschutz-Beratung.
- **Zugangsdaten niemals in den Chat oder ins Repository schreiben.**
