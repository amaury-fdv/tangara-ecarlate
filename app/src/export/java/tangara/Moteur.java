package tangara;

import java.awt.EventQueue;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.mozilla.javascript.BaseFunction;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.NativeArray;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;
import org.mozilla.javascript.Undefined;

/**
 * Fait tourner le même moteur que Tangara (moteur.js, fabriqué à partir de src/moteur) dans son propre fil.
 * Rien n'est interprété en Java : les deux donnent donc le même résultat.
 */
class Moteur {
  /** Une fonction très récursive a besoin de place. Le moteur s'arrête lui-même bien avant cette limite. */
  private static final long PILE = 256L << 20;

  private final ScheduledExecutorService fil = Executors.newSingleThreadScheduledExecutor(r -> {
    Thread t = new Thread(null, r, "programme", PILE);
    t.setDaemon(true);
    return t;
  });
  private final Consumer<List<Dessin>> montrer;
  private final Consumer<String> ecrire;
  private final Consumer<String> expliquer;
  private final Consumer<String> nommer;
  private final Consumer<Dialogue> demanderReponse;
  private final Sons sons;
  private Scriptable portee;
  private Scriptable moteur;
  private Scriptable squelettes;
  private ScheduledFuture<?> suite;

  Moteur(Consumer<List<Dessin>> montrer, Consumer<String> ecrire, Consumer<String> expliquer, Consumer<String> nommer, Consumer<Dialogue> demanderReponse, Consumer<Boolean> montrerMicro) {
    sons = new Sons(ouvert -> EventQueue.invokeLater(() -> montrerMicro.accept(ouvert)), () -> fermerMicro("Le micro ne répond plus. Ce qui a été enregistré avant est gardé."));
    this.montrer = montrer;
    this.ecrire = ecrire;
    this.expliquer = expliquer;
    this.nommer = nommer;
    this.demanderReponse = demanderReponse;
    dansLeFil(this::demarrer);
  }

  /** Une petite fenêtre qui attend une réponse. */
  static class Dialogue {
    final int id;
    final String texte;
    final String[] boutons;

    Dialogue(Scriptable d) {
      id = (int) nombre(d, "id");
      texte = texte(d, "texte");
      NativeArray noms = (NativeArray) ScriptableObject.getProperty(d, "boutons");
      boutons = new String[(int) noms.getLength()];
      for (int i = 0; i < boutons.length; i++) boutons[i] = Context.toString(noms.get(i, noms));
    }
  }

  static String lire(String nom) throws IOException {
    try (InputStream entree = Moteur.class.getResourceAsStream("/" + nom)) {
      if (entree == null) throw new IOException(nom + " manque");
      return new String(entree.readAllBytes(), StandardCharsets.UTF_8);
    }
  }

  void cliquer(int objet) {
    demander("{genre:'clic',objet:" + objet + "}");
  }

  /** Le nom d'une touche contient n'importe quelle lettre : il passe par une variable, jamais par le texte de la demande. */
  void touche(String nom, boolean appuyee) {
    demander("{genre:'touche',touche:String(valeur),appuyee:" + appuyee + "}", nom);
  }

  void saisir(int objet, String texte, boolean valide) {
    demander("{genre:'saisie',objet:" + objet + ",texte:String(valeur),valide:" + valide + "}", texte);
  }

  void tracer(int objet, String points) {
    demander("{genre:'tracer',objet:" + objet + ",points:String(valeur)}", points);
  }

  /** Voir EtapeSouris dans protocole.ts. */
  void souris(int objet, String etape, double x, double y) {
    demander("{genre:'souris',objet:" + objet + ",etape:'" + etape + "',x:" + x + ",y:" + y + "}");
  }

  void repondre(int dialogue, int choix) {
    demander("{genre:'repondre',dialogue:" + dialogue + ",choix:" + choix + "}");
  }

  /** `probleme` est vide si l'élève l'a voulu. */
  void fermerMicro(String probleme) {
    demander("{genre:'fermerMicro',probleme:String(valeur)||null}", probleme);
  }

  void imageAffichee() {
    demander("{genre:'imageAffichee'}");
  }

  private interface Action {
    void faire(Context contexte) throws IOException;
  }

  private void dansLeFil(Action action) {
    fil.execute(() -> executer(action));
  }

  private void executer(Action action) {
    Context contexte = Context.enter();
    try {
      contexte.setLanguageVersion(Context.VERSION_ES6);
      action.faire(contexte);
    } catch (Throwable e) {
      e.printStackTrace();
      EventQueue.invokeLater(() -> expliquer.accept("Ce programme ne peut pas continuer. Essaie-le dans Tangara."));
    } finally {
      Context.exit();
    }
  }

  private void demander(String demande) {
    demander(demande, "");
  }

  private void demander(String demande, String valeur) {
    dansLeFil(c -> {
      ScriptableObject.putProperty(portee, "valeur", valeur);
      c.evaluateString(portee, "moteur.recevoir(" + demande + ")", "demande", 1, null);
      avancer(c);
    });
  }

  private void demarrer(Context c) throws IOException {
    ScriptableObject s = c.initStandardObjects();
    portee = s;
    s.put("horloge", s, fonction(valeurs -> System.nanoTime() / 1e6));
    s.put("annoncer", s, fonction(valeurs -> {
      recevoir((Scriptable) valeurs[0]);
      return Undefined.instance;
    }));
    String programme = lire("programme.tgr");
    s.put("source", s, programme);
    s.put("images", s, lire("images.json"));
    s.put("sons", s, lire("sons.json"));
    c.evaluateString(s, "var globalThis = this, console = { error: function () {} };", "depart", 1, null);
    c.evaluateString(s, lire("moteur.js"), "moteur.js", 1, null);
    moteur = (Scriptable) c.evaluateString(s, "var moteur = creerMoteur(horloge, annoncer); moteur", "depart", 1, null);
    squelettes = (Scriptable) s.get("SQUELETTES", s);
    c.evaluateString(s, "images = JSON.parse(String(images)); sons = JSON.parse(String(sons))", "depart", 1, null);
    for (String nom : enregistres(programme, "png|jpe?g")) ajouterImage(c, nom);
    for (String nom : enregistres(programme, "wav")) ajouterSon(c, nom);
    c.evaluateString(s, "moteur.recevoir({ genre: 'images', numero: 0, images: images, sons: sons })", "depart", 1, null);
    c.evaluateString(s, "moteur.recevoir({ genre: 'executer', source: String(source), numero: 1 })", "depart", 1, null);
    avancer(c);
  }

  /** Les fichiers que ce programme a écrits à côté de lui une autre fois. */
  private static java.util.Set<String> enregistres(String programme, String fins) {
    java.util.Set<String> noms = new java.util.TreeSet<>();
    Matcher m = Pattern.compile("[^\"/\\\\]+?\\.(?:" + fins + ")(?=\")", Pattern.CASE_INSENSITIVE).matcher(programme);
    while (m.find()) if (new File(Images.dossier(), m.group()).isFile()) noms.add(m.group());
    return noms;
  }

  /** Ajoute à la liste « images » une image rangée à côté du .jar. Faux si elle ne peut pas être lue. */
  private boolean ajouterImage(Context c, String nom) {
    String source = Images.FICHIER + new File(Images.dossier(), nom).getPath();
    BufferedImage image = Images.lire(source);
    if (image == null) return false;
    ScriptableObject.putProperty(portee, "nom", nom);
    ScriptableObject.putProperty(portee, "lieu", source);
    c.evaluateString(portee, "images.push({ nom: String(nom), source: String(lieu), largeur: " + image.getWidth() + ", hauteur: " + image.getHeight() + " })", "image", 1, null);
    return true;
  }

  /** Ajoute à la liste « sons » un son rangé à côté du .jar. Faux s'il ne peut pas être lu. */
  private boolean ajouterSon(Context c, String nom) {
    String source = Sons.sourceDe(nom);
    int duree = sons.duree(source);
    if (duree == 0) return false;
    ScriptableObject.putProperty(portee, "nom", nom);
    ScriptableObject.putProperty(portee, "lieu", source);
    c.evaluateString(portee, "sons.push({ nom: String(nom), source: String(lieu), duree: " + duree + " })", "son", 1, null);
    return true;
  }

  private void enregistrerSon(int numero, Scriptable d) {
    String nom = texte(d, "nom");
    String source = texte(d, "source");
    double debut = nombre(d, "debut");
    double fin = nombre(d, "fin");
    dansLeFil(c -> {
      String probleme = "";
      try {
        sons.enregistrer(nom, source, debut, fin);
        if (!ajouterSon(c, nom)) probleme = nom + " ne peut pas être lu.";
      } catch (IOException e) {
        probleme = nom + " n'est pas enregistré : on ne peut pas écrire dans le dossier de ce programme.";
      }
      ScriptableObject.putProperty(portee, "valeur", probleme);
      c.evaluateString(portee, "valeur = String(valeur); moteur.recevoir({ genre: 'sonPret', numero: " + numero + ", son: valeur ? null : sons[sons.length - 1], probleme: valeur || null })", "demande", 1, null);
      avancer(c);
    });
  }

  private void micro(int numero, String etape) {
    if (etape.equals("commencer")) sons.ouvrirMicro(probleme -> demander("{genre:'microOuvert',numero:" + numero + ",probleme:String(valeur)||null}", probleme == null ? "" : probleme));
    else if (etape.equals("abandonner")) sons.fermerMicro();
    else sons.finirMicro((source, duree) -> {
      if (source == null) demander("{genre:'sonPret',numero:" + numero + ",son:null,probleme:String(valeur)}", "Rien n'a été enregistré. Attends un peu avant d'arrêter l'enregistrement.");
      else demander("{genre:'sonPret',numero:" + numero + ",son:{nom:'',source:String(valeur),duree:" + duree + "},probleme:null}", source);
    });
  }

  private void enregistrer(int numero, Scriptable d) {
    String nom = texte(d, "nom");
    BufferedImage image = new Feuille().peindre((int) nombre(d, "largeur"), (int) nombre(d, "hauteur"), textes(d, "gestes"));
    dansLeFil(c -> {
      String probleme = "";
      try {
        Images.enregistrer(image, nom);
        if (!ajouterImage(c, nom)) probleme = nom + " ne peut pas être lue.";
      } catch (IOException e) {
        probleme = nom + " n'est pas enregistré : on ne peut pas écrire dans le dossier de ce programme.";
      }
      ScriptableObject.putProperty(portee, "valeur", probleme);
      c.evaluateString(portee, "valeur = String(valeur); moteur.recevoir({ genre: 'imageEnregistree', numero: " + numero + ", image: valeur ? null : images[images.length - 1], probleme: valeur || null })", "demande", 1, null);
      avancer(c);
    });
  }

  /** Dit au moteur où une image est transparente. Null si elle ne peut pas être lue : tout est plein. */
  private void lireMasque(int numero, String source, Object couleur) {
    dansLeFil(c -> {
      BufferedImage image = Images.lire(source);
      if (image != null && couleur != null) image = Images.enlever(image, java.awt.Color.decode(couleur.toString()).getRGB());
      ScriptableObject.putProperty(portee, "valeur", image == null ? null : Images.resumer(image));
      c.evaluateString(portee, "moteur.recevoir({ genre: 'masqueLu', numero: " + numero + ", resume: valeur === null ? null : String(valeur) })", "demande", 1, null);
      avancer(c);
    });
  }

  private void avancer(Context c) {
    if (suite != null) suite.cancel(false);
    Object delai = ScriptableObject.callMethod(c, moteur, "avancer", new Object[0]);
    if (delai != null) suite = fil.schedule(() -> executer(this::avancer), (long) Math.ceil(Context.toNumber(delai)), TimeUnit.MILLISECONDS);
  }

  private void recevoir(Scriptable annonce) {
    if (texte(annonce, "genre").equals("enregistrerImage")) enregistrer((int) nombre(annonce, "numero"), (Scriptable) ScriptableObject.getProperty(annonce, "dessin"));
    if (texte(annonce, "genre").equals("masque")) lireMasque((int) nombre(annonce, "numero"), texte((Scriptable) ScriptableObject.getProperty(annonce, "image"), "source"), ScriptableObject.getProperty(annonce, "couleur"));
    if (texte(annonce, "genre").equals("enregistrerSon")) enregistrerSon((int) nombre(annonce, "numero"), (Scriptable) ScriptableObject.getProperty(annonce, "son"));
    if (texte(annonce, "genre").equals("micro")) micro((int) nombre(annonce, "numero"), texte(annonce, "etape"));
    if (!texte(annonce, "genre").equals("image")) return;
    Object bruits = ScriptableObject.getProperty(annonce, "sons");
    if (bruits instanceof NativeArray) {
      var lectures = new java.util.ArrayList<Sons.Lecture>();
      for (Object l : (NativeArray) bruits) lectures.add(new Sons.Lecture((Scriptable) l));
      sons.montrer(lectures);
    }
    Object titre = ScriptableObject.getProperty(annonce, "titre");
    Object scene = ScriptableObject.getProperty(annonce, "scene");
    List<Dessin> dessins = scene instanceof NativeArray ? Dessin.lire((NativeArray) scene, squelettes) : null;
    Object ouvert = ScriptableObject.getProperty(annonce, "dialogue");
    Dialogue dialogue = ouvert instanceof Scriptable ? new Dialogue((Scriptable) ouvert) : null;
    var messages = new java.util.ArrayList<String[]>();
    for (Object m : (NativeArray) ScriptableObject.getProperty(annonce, "messages")) messages.add(new String[] {texte((Scriptable) m, "genre"), texte((Scriptable) m, "texte")});
    EventQueue.invokeLater(() -> {
      if (titre != null) nommer.accept(titre.toString());
      if (dessins != null) montrer.accept(dessins);
      imageAffichee();
      for (String[] m : messages) {
        if (m[0].equals("message")) ecrire.accept(m[1]);
        else if (m[0].equals("erreur")) expliquer.accept(m[1]);
      }
      // En dernier : cette fenêtre bloque la suite jusqu'à la réponse.
      if (dialogue != null) demanderReponse.accept(dialogue);
    });
  }

  static String texte(Scriptable objet, String cle) {
    return Context.toString(ScriptableObject.getProperty(objet, cle));
  }

  static double nombre(Scriptable objet, String cle) {
    return Context.toNumber(ScriptableObject.getProperty(objet, cle));
  }

  static List<String> textes(Scriptable objet, String cle) {
    List<String> liste = new java.util.ArrayList<>();
    for (Object o : (NativeArray) ScriptableObject.getProperty(objet, cle)) liste.add(Context.toString(o));
    return liste;
  }

  private interface Corps {
    Object faire(Object[] valeurs);
  }

  private static BaseFunction fonction(Corps corps) {
    return new BaseFunction() {
      @Override
      public Object call(Context c, Scriptable s, Scriptable ici, Object[] valeurs) {
        return corps.faire(valeurs);
      }
    };
  }
}
