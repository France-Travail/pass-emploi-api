# language: fr
Fonctionnalité: Orientation, un jeune qui change d'avis sur la santé

  Yanis, 20 ans, CAP en poche, aime le travail manuel. Il refuse la santé (« l'hôpital, le sang ») parce
  qu'il ne connaît pas ces métiers. Ambulancier lui fait comprendre qu'on peut soigner sans longues études.

  Scénario: Yanis s'ouvre à la santé après avoir vu ambulancier
    Étant donné un jeune qui choisit la pastille « J'aime le travail manuel »
    Et qui n'est pas intéressé par le domaine « Santé »
    Et qui est intéressé par le domaine « Transport et logistique »
    Et qui, dès qu'il a vu « Ambulancier / Ambulancière », devient intéressé par les fiches :
      | Ambulancier / Ambulancière                       |
      | Auxiliaire ambulancier / Auxiliaire ambulancière |
      | Aide-soignant / Aide-soignante                   |
    Et qui reste pas intéressé par les fiches :
      | Infirmier / Infirmière anesthésiste (IADE)       |
      | Infirmier / Infirmière en soins généraux (IDE)   |
    Quand il fait son exploration jusqu'au résultat
    Alors une fiche parmi les suivantes lui est proposée dans les 15 premières cartes :
      | Ambulancier / Ambulancière                       |
      | Auxiliaire ambulancier / Auxiliaire ambulancière |
    Et s'il a vu « Ambulancier / Ambulancière », son top 3 contient au moins une fiche où il est devenu intéressé
    Et son top 3 ne contient aucune des fiches où il est resté pas intéressé
