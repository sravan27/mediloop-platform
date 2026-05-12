# Translation Fixes Needed

## Issues Found

### 1. Help Center Page - Popular Articles
**Problem:** Article titles and descriptions from the backend are not being translated
**Solution:** The translations exist in the `articles` and `articleExcerpts` objects but need to be applied properly

### 2. Safety Page - Luxembourgish
**Missing Keys in `/translations/lu.ts` safetyPage section (after line 1215):**

Add these keys:
```typescript
reportConcern: 'Sécherheetsbedenken mellen',
contactSafety: 'Sécherheet Team kontaktéieren',
stat1: 'Verifizéiert Gesondheetsversuergung',
stat2: 'Konform',
stat3: 'Sécher heetsiwwerwaachung',
stat4: 'Verschlësselung',
howWeKeepSafe: 'Wéi mir Iech sécher halen',
howWeKeepSafeDesc: 'Ëmfaassend Sécherheetsmoosnamen op all Niveau vun eiser Plattform',
feature1Title: 'Verifizéiert Gesondheetsversuergungspersonal',
feature1Desc: 'All Dokteren a Spezialisten si verifizéiert, lizenzéiert Fachleit mat regulären Qualifikatiounsprüfungen a Leeschtungsiwwerwaachung.',
feature2Title: 'End-to-End Verschlësselung',
feature2Desc: 'Är Gesondheetsdate ginn mat militärescher 256-Bit Verschlësselung geschützt vun dem Moment wou Dir se agitt bis se bei Ärem Dokter ukommen.',
feature3Title: 'GDPR & HIPAA Konformitéit',
feature3Desc: 'Voll Konformitéit mat europäeschen Dateschutzreglementéierungen an internationale Gesondheetsversuergungsprivatsphärstandarden.',
feature4Title: 'Sécher Dokumentespeicherung',
feature4Desc: 'Medizinesch Akten a Rezepter gespäichert a zertifizéierter séchere Cloud-Infrastruktur mat regulären Backupen a Katastropherhielung.',
feature5Title: 'Privatsphär duerch Design',
feature5Desc: 'Är Daten sinn Är. Mir deelen, verkafen oder benotzen Är Gesondheetsinfo ni ouni Är explizit Zoustëmmung.',
feature6Title: '24/7 Sécherheetsiwwerwaachung',
feature6Desc: 'Kontinuéierlech Iwwerwaachung fir Sécherheetsbedrohungen, verdächteg Aktivitéit a Systemintegritéit mat immediaten Äntwertprotokoller.',
emergencyProtocolsTitle: 'Noudfallprotokoller',
emergencyProtocolsDesc: 'Wat maachen a dréngenden medizineschen Situatiounen',
emergency1Title: 'Mediloop ass NET fir Noudfäll',
emergency1Content: 'Eis Plattform bitt net-noudréngend Gesondheetsversuergungsservicer un. Fir liewensgefährlech Situatiounen, schwéier Verletzungen oder dréngend medizinesch Besoinen, rifft ëmmer direkt den Noutruff un.',
emergency2Title: 'Wéini den Noutruff uruffen',
emergency2Content: 'Rufft 112 direkt un fir: Brëschtschmerzen, Schwieregkeeten beim Otmen, schwéiert Blutten, Bewosstseinverloscht, schwéier allergesch Reaktiounen, Schlaganfallsymptomer oder all liewensgefährlech Zoustand.',
emergency3Title: 'Wéi Mediloop mat dréngenden Ufroe ëmgeet',
emergency3Content: 'Wann Dir eng dréngend Konsultatiounsufro maacht, äntwerten eis Dokteren esou séier wéi méiglech, typesch bannent 2 Stonnen. Mä dat soll den Noutruff net ersetzen.',
emergency4Title: 'No Geschäftszäite Support',
emergency4Content: 'Fir net-noudréngend Froen baussent den normale Stonnen, kënnt Dir eisem Supportteam eng Message schécken oder eng Konsultatioun fir déi nächst verfügbar Zäit buchen.',
emergencyNumbersTitle: 'Noutruff Nummeren',
emergencyNumbersLux: 'Lëtzebuerg Noutruff: 112',
emergencyNumbersFra: 'Frankräich Noutruff: 15 (SAMU) oder 112',
emergencyNumbersNote: 'Dës Nummere si nëmmen fir medizinesch Noudfäll. Rufft ëmmer un wann Dir Iech net sécher sidd ob eng Situatioun en Noufall ass.',
medicationSafetyTitle: 'Medikamentesécherheet',
medicationSafetyDesc: 'Wéi mir sécher Verschreiwung a Liwwerung vun Äre Medikamenter garantéieren',
medSafety1: 'Lizenzéiert Apdikten: All Medikamenter gi vun voll lizenzéierten an inspektéierten Apdikten bezunn',
medSafety2: 'Apdikerverifikatioun: All Rezept gëtt vun engem zertifizéierten Apdiker iwwerpréift ier et ausginn gëtt',
medSafety3: 'Medikamentinteraktiounschecken: Automatesch Systemer iwwerpréiwen op potenziell Interaktiounen mat Äre aktuellen Medikamenter',
medSafety4: 'Temperaturkontrolléiert Liwwerung: Medikamenter déi Killung brauchen gi a spezialiséierten Containere transportéiert',
medSafety5: 'Manipulatiounssëcher Verpackung: All Medikamenter kommen a versigelter, manipulatiounssëcherer Verpackung un',
medSafety6: 'Medikamenteberodung: Apdikte stinn zur Verfügung fir Froen iwwer Är Rezepter ze beäntweren',
reportSafetyConcernTitle: 'Sécherheetsbedenken mellen',
reportSafetyConcernDesc: 'Äre Feedback hëlleft eis déi héchsten Sécherheetsstandarder ze erhalen',
reportStep1: 'Klickt op "Sécherheetsbedenken mellen" Knäppchen oder schéckt eng E-Mail un safety@mediloop.com',
reportStep2: 'Gitt Detailer iwwer den Tëschefall, inklusiv Datum, Zäit a wat geschitt ass',
reportStep3: 'Eist Sécherheitsteam bestätegt den Empfang bannent 24 Stonnen',
reportStep4: 'Mir ënnersichen all Meldungen a huelen entspriechend Moossnamen fir zukünfteg Problemer ze verhënneren',
floatingCertified: 'Zertifizéiert Sécher',
floatingGDPR: 'GDPR & HIPAA',
howToReportTitle: 'Wéi ee Problem mellen',
safetyTeamContactTitle: 'Sécherheitsteam Kontakt',
safetyTeamContactDesc: 'Fir dréngend Sécherheetsbedenken, kontaktéiert eist dedizéiert Sécherheitsteam direkt.',
emailLabel: 'E-Mail',
phoneLabel: 'Telefon',
available24x7: 'Disponibel 24/7 fir dréngend Sécherheetsbedenken',
dataControlTitle: 'Är Daten, Är Kontroll',
dataControlDesc: 'Mir gleewe un Transparenz a ginn Iech komplett Kontroll iwwer Är Gesondheetsinfo.',
readPrivacyPolicy: 'Liest eis Dateschutzrichtlinn',
dataFeature1: 'Zougang zu Ären kompletten medizineschen Akten ëmmer',
dataFeature2: 'Luet erof oder exportéiert Är Daten a Standard-Formater',
dataFeature3: 'Kontrolléiert wee Är Gesondheetsinfo gesäit',
dataFeature4: 'Verlaangt Dateschläschung am Aklang mat GDPR',
dataFeature5: 'Kritt kloer Notifikatiounen iwwer wéi Är Daten benotzt ginn',
```

### 3. Contact Form - Missing Placeholders
**All 4 languages need these keys added to the `contact` section:**

**Luxembourgish (after line 535):**
```typescript
formBadge: 'Séier Äntwert',
formTitle: 'Schéckt eis eng Message',
formSubtitle: 'Fëllt de Formulaire hei drënner aus an eist Team mellt sech bannent 24 Stonnen bei Iech.',
nameLabel: 'Volle Numm *',
namePlaceholder: 'John Doe',
emailLabel: 'E-Mail Adress *',
emailPlaceholder: 'john@example.com',
phoneLabel: 'Telefonsnummer',
phonePlaceholder: '+352 123 456 789',
subjectLabel: 'Sujet *',
subjectPlaceholder: 'Wéi kënne mir hëllefen?',
messageLabel: 'Message *',
messagePlaceholder: 'Erzielt eis méi iwwer Är Ufro...',
submitBtn: 'Message schécken',
submitting: 'Gëtt geschéckt...',
```

**French:**
```typescript
formBadge: 'Réponse Rapide',
formTitle: 'Envoyez-nous un Message',
formSubtitle: 'Remplissez le formulaire ci-dessous et notre équipe vous répondra dans les 24 heures.',
nameLabel: 'Nom Complet *',
namePlaceholder: 'Jean Dupont',
emailLabel: 'Adresse E-mail *',
emailPlaceholder: 'jean@example.com',
phoneLabel: 'Numéro de Téléphone',
phonePlaceholder: '+33 1 23 45 67 89',
subjectLabel: 'Sujet *',
subjectPlaceholder: 'Comment pouvons-nous vous aider?',
messageLabel: 'Message *',
messagePlaceholder: 'Parlez-nous de votre demande...',
submitBtn: 'Envoyer le Message',
submitting: 'Envoi en cours...',
```

**Italian:**
```typescript
formBadge: 'Risposta Veloce',
formTitle: 'Inviaci un Messaggio',
formSubtitle: 'Compila il modulo qui sotto e il nostro team ti risponderà entro 24 ore.',
nameLabel: 'Nome Completo *',
namePlaceholder: 'Mario Rossi',
emailLabel: 'Indirizzo Email *',
emailPlaceholder: 'mario@example.com',
phoneLabel: 'Numero di Telefono',
phonePlaceholder: '+39 123 456 7890',
subjectLabel: 'Oggetto *',
subjectPlaceholder: 'Come possiamo aiutarti?',
messageLabel: 'Messaggio *',
messagePlaceholder: 'Raccontaci di più sulla tua richiesta...',
submitBtn: 'Invia Messaggio',
submitting: 'Invio in corso...',
```

### 4. Guidelines Page
Need to check if Luxembourgish has all the guideline sections properly translated.

## Next Steps
1. Manually add these keys to the respective translation files
2. Test each page in all 4 languages
3. Verify the backend article translations are being applied
