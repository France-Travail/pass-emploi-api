# language: fr
Fonctionnalité: Orientation, un jeune qui aime le sport

  Inès, 19 ans, sans diplôme, en Mission Locale. Elle fait du foot en club et entraîne les petits le
  mercredi. Elle ne veut surtout pas être derrière un écran toute la journée.

  Scénario: Inès se voit proposer des métiers du sport, pas de bureau
    Étant donné un jeune qui choisit la pastille « J'aime l'activité physique »
    Et qui est intéressé par le domaine « Hôtellerie-restauration, tourisme, loisirs et animation »
    Et qui n'est pas intéressé par le domaine « Support à l'entreprise »
    Et qui n'est pas intéressé par la fiche « Sportif professionnel / Sportive professionnelle »
    Quand il fait son exploration jusqu'au résultat
    Alors son top 3 contient au moins une fiche parmi :
      | Educateur sportif / Educatrice sportive    |
      | Animateur / Animatrice de loisirs sportifs |
      | Moniteur / Monitrice en salle de sport     |
    Et son top 3 ne contient aucune fiche du domaine « Support à l'entreprise »
