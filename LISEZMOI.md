# Constat amiable européen

## Utiliser
Ouvrir `index.html` dans un navigateur. Pour l'installer sur un téléphone et l'utiliser hors ligne, le dossier doit être mis en ligne en HTTPS.

## Créer un vrai modèle 3D (sur un Mac)
1. Dans l'application, étape « Terminer » : « Tout télécharger (ZIP avec photos originales) ».
2. Décompresser le ZIP.
3. Dans le Terminal, depuis ce dossier, lancer pour chaque dossier de photos :

        swift photogrammetrie/reconstruire.swift /chemin/vers/2-vehicule-A vehicule-A.usdz

Le fichier `.usdz` s'ouvre avec Coup d'œil (barre d'espace dans le Finder).
Il faut au moins 10 photos par dossier, 30 ou plus conseillé. Les carrosseries brillantes et les vitres se reconstruisent mal.

## Limites
- Le code d'accès bloque l'ouverture de l'application mais ne chiffre pas les données.
- L'alerte « floue ou sombre » est une estimation automatique : vérifiez toujours la photo.
- L'échéance de déclaration ne tient pas compte des jours fériés.
- Les compléments et les écrans ajoutés récemment ne sont pas traduits.
- La scène 3D de l'application illustre le croquis : ce n'est pas un relevé mesuré.
- Les traductions couvrent les principaux écrans de saisie ; le document imprimé est en français.
- Ce n'est pas l'application officielle « e-constat auto ».
