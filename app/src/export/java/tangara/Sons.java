package tangara;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import javax.sound.sampled.AudioFileFormat;
import javax.sound.sampled.AudioFormat;
import javax.sound.sampled.AudioInputStream;
import javax.sound.sampled.AudioSystem;
import javax.sound.sampled.LineUnavailableException;
import javax.sound.sampled.SourceDataLine;
import javax.sound.sampled.TargetDataLine;
import javax.sound.sampled.UnsupportedAudioFileException;

/** Les haut-parleurs et le micro. Suit la liste de sons que le moteur envoie, comme sono.ts dans Tangara. */
class Sons {
  /** Début de la source d'un son qui vient du micro. */
  private static final String MICRO = "micro:";
  private static final AudioFormat VOIX = new AudioFormat(44100f, 16, 1, true, false);
  /** Un peu plus que la limite du moteur, qui finit l'enregistrement normalement. */
  private static final int MICRO_MAX = 125 * 44100 * 2;
  /** Pendant les tests, une note remplace le micro de la personne qui travaille. */
  private static final boolean ESSAI = Boolean.getBoolean("tangara.essai");
  /** Combien de sons ont vraiment commencé : lu par les tests. */
  static volatile int joues;
  /** Combien de fois il a fallu ouvrir un haut-parleur : lu par les tests. */
  static volatile int ouverts;
  /** La plus longue avance prise par un son, en millièmes de seconde : lue par les tests. */
  static volatile int avance;

  /** Un son lu, prêt à être écouté. */
  static class Contenu {
    final AudioFormat format;
    final byte[] octets;

    Contenu(AudioFormat format, byte[] octets) {
      this.format = format;
      this.octets = octets;
    }

    int place(double ms) {
      return place(ms, octets.length);
    }

    int place(double ms, int max) {
      return (int) Math.max(0, Math.min(max, (long) (ms * format.getFrameRate() / 1000) * format.getFrameSize()));
    }

    /** Une mesure du premier canal, de -32768 à 32767. */
    int mesure(int place) {
      return format.isBigEndian() ? octets[place] << 8 | octets[place + 1] & 0xff : octets[place + 1] << 8 | octets[place] & 0xff;
    }

    int duree() {
      return (int) Math.max(1, octets.length / format.getFrameSize() * 1000L / (long) format.getFrameRate());
    }
  }

  /** Voir LectureSon dans protocole.ts. */
  static class Lecture {
    final int numero;
    final String source;
    final double depuis;
    final double fin;
    final double volume;

    Lecture(org.mozilla.javascript.Scriptable s) {
      numero = (int) Moteur.nombre(s, "numero");
      source = Moteur.texte(s, "source");
      depuis = Moteur.nombre(s, "depuis");
      fin = Moteur.nombre(s, "fin");
      volume = Moteur.nombre(s, "volume");
    }
  }

  /** Ouvrir un haut-parleur ou un micro peut prendre du temps : le programme et la fenêtre n'attendent pas. */
  private final ExecutorService fil = Executors.newSingleThreadExecutor(r -> {
    Thread t = new Thread(r, "sons");
    t.setDaemon(true);
    return t;
  });
  /** Les sons connus. Null : impossible à écouter. */
  private final Map<Integer, Voix> lectures = new HashMap<>();
  private static final Map<String, Contenu> LUS = new ConcurrentHashMap<>();
  private final Consumer<Boolean> signe;
  private final Runnable perdu;
  private Ecouteur micro;
  private int numeroVoix;

  /** `signe` reçoit vrai quand le micro s'ouvre, faux quand il se ferme. `perdu` : le micro s'est arrêté tout seul. */
  Sons(Consumer<Boolean> signe, Runnable perdu) {
    this.signe = signe;
    this.perdu = perdu;
  }

  // ----- Écouter -----

  void montrer(List<Lecture> voulues) {
    fil.execute(() -> {
      for (Integer numero : List.copyOf(lectures.keySet())) {
        if (voulues.stream().anyMatch(v -> v.numero == numero)) continue;
        Voix voix = lectures.remove(numero);
        if (voix != null) voix.arreter();
      }
      for (Lecture v : voulues) {
        if (!lectures.containsKey(v.numero)) lectures.put(v.numero, jouer(v.source, v.depuis, v.fin, v.volume));
        else if (lectures.get(v.numero) != null) lectures.get(v.numero).volume = v.volume;
      }
    });
  }

  /** Le son d'une vidéo, et où il en est. */
  private static class Bruit {
    final Voix voix;
    final String source;
    final double depuis;
    final long recu = System.nanoTime();

    Bruit(Voix voix, String source, double depuis) {
      this.voix = voix;
      this.source = source;
      this.depuis = depuis;
    }

    double lieu() {
      return depuis + (System.nanoTime() - recu) / 1e6;
    }
  }

  /** Un petit écart entre l'image et le son ne se remarque pas. Le corriger ferait sauter le son. */
  private static final double ECART_MS = 350;
  private final Map<Integer, Bruit> bruits = new HashMap<>();

  /** Les vidéos à l'écran, dans toutes les fenêtres. Leur son ne s'entend qu'à la vitesse normale. */
  void suivre(List<Dessin.Film> films) {
    fil.execute(() -> {
      Map<Integer, Bruit> avant = new HashMap<>(bruits);
      bruits.clear();
      for (Dessin.Film f : films) {
        if (!f.marche || f.vitesse != 1 || f.bande == null || f.bande.son == null) continue;
        Bruit ancien = avant.get(f.id);
        if (ancien != null && ancien.source.equals(f.bande.son) && Math.abs(ancien.lieu() - f.moment) < ECART_MS) {
          bruits.put(f.id, avant.remove(f.id));
          continue;
        }
        // Pendant les tests, rien ne s'entend sur l'ordinateur de la personne qui travaille.
        bruits.put(f.id, new Bruit(jouer(f.bande.son, f.moment, Integer.MAX_VALUE, ESSAI ? 0 : 1), f.bande.son, f.moment));
      }
      for (Bruit b : avant.values()) if (b.voix != null) b.voix.arreter();
    });
  }

  /** Null si on ne peut pas l'écouter, par exemple sans haut-parleur : le programme continue sans bruit. */
  private Voix jouer(String source, double depuis, double jusque, double volume) {
    Contenu contenu = lire(source);
    if (contenu == null) return null;
    int debut = contenu.place(depuis);
    int longueur = contenu.place(jusque) - debut;
    if (longueur <= 0) return null;
    try {
      Voix voix = new Voix(contenu, debut, debut + longueur, volume);
      voix.start();
      joues++;
      return voix;
    } catch (LineUnavailableException | IllegalArgumentException | IllegalStateException | SecurityException e) {
      return null;
    }
  }

  /**
   * Un son en train de jouer, dans son propre fil. Le Clip de Java prend une seconde d'avance : un changement de volume
   * s'entendrait aussi tard. Ici le son part par petits morceaux, et le volume est appliqué juste avant.
   */
  private static class Voix extends Thread {
    private static final int AVANCE_MS = 100;
    private static final int MORCEAU_MS = 10;
    private final SourceDataLine ligne;
    private final Contenu contenu;
    private final int fin;
    private int place;
    volatile double volume;
    private volatile boolean arretee;

    Voix(Contenu contenu, int debut, int fin, double volume) throws LineUnavailableException {
      super("son");
      setDaemon(true);
      setPriority(MAX_PRIORITY);
      this.contenu = contenu;
      this.fin = fin;
      this.volume = volume;
      place = debut;
      ligne = HautParleur.prendre(contenu.format, contenu.place(AVANCE_MS, Integer.MAX_VALUE));
      avance = Math.max(avance, (int) (ligne.getBufferSize() / contenu.format.getFrameSize() * 1000L / (long) contenu.format.getFrameRate()));
    }

    @Override
    public void run() {
      byte[] morceau = new byte[contenu.place(MORCEAU_MS, Integer.MAX_VALUE)];
      double force = volume;
      while (!arretee && place < fin) {
        int n = Math.min(morceau.length, fin - place);
        double voulue = volume;
        for (int i = 0; i + 1 < n; i += 2) {
          // D'un volume à l'autre peu à peu : un saut ferait un petit bruit.
          int v = (int) Math.round(contenu.mesure(place + i) * (force + (voulue - force) * i / n));
          v = Math.max(-32768, Math.min(32767, v));
          morceau[i] = (byte) v;
          morceau[i + 1] = (byte) (v >> 8);
        }
        force = voulue;
        // Moins que demandé : le son vient d'être arrêté, ou le haut-parleur est débranché.
        if (ligne.write(morceau, 0, n) < n && !arretee) {
          ligne.close();
          return;
        }
        place += n;
      }
      if (!arretee) ligne.drain();
      ligne.flush();
      HautParleur.rendre(ligne);
    }

    void arreter() {
      arretee = true;
      // Sans arrêter la ligne : la relancer prendrait plus de temps que n'en dure un petit bruit.
      ligne.flush();
    }
  }

  /**
   * Les lignes ouvertes vers le haut-parleur. En ouvrir une prend du temps, surtout sous Windows : un son relancé
   * plusieurs fois par seconde serait coupé avant d'être entendu. Une ligne libre reste donc ouverte un moment.
   */
  private static class HautParleur {
    private static final long REPOS_MS = 10_000;
    private static final int LIBRES_MAX = 8;
    private static final java.util.ArrayDeque<HautParleur> LIBRES = new java.util.ArrayDeque<>();
    private static boolean surveille;
    private final SourceDataLine ligne;
    private final long depuis = System.nanoTime();

    private HautParleur(SourceDataLine ligne) {
      this.ligne = ligne;
    }

    static SourceDataLine prendre(AudioFormat format, int avance) throws LineUnavailableException {
      synchronized (LIBRES) {
        for (var i = LIBRES.descendingIterator(); i.hasNext();) {
          SourceDataLine libre = i.next().ligne;
          if (!libre.getFormat().matches(format)) continue;
          i.remove();
          if (libre.isOpen()) return libre;
        }
      }
      SourceDataLine neuve = AudioSystem.getSourceDataLine(format);
      neuve.open(format, avance);
      neuve.start();
      ouverts++;
      return neuve;
    }

    static void rendre(SourceDataLine ligne) {
      synchronized (LIBRES) {
        LIBRES.add(new HautParleur(ligne));
        if (LIBRES.size() > LIBRES_MAX) LIBRES.remove().ligne.close();
        if (surveille) return;
        surveille = true;
      }
      Thread t = new Thread(HautParleur::surveiller, "haut-parleurs");
      t.setDaemon(true);
      t.start();
    }

    /** Sans bruit depuis un moment, on rend les haut-parleurs à l'ordinateur. */
    private static void surveiller() {
      while (true) {
        try {
          Thread.sleep(1000);
        } catch (InterruptedException e) {
          return;
        }
        synchronized (LIBRES) {
          while (!LIBRES.isEmpty() && System.nanoTime() - LIBRES.peek().depuis > REPOS_MS * 1_000_000) LIBRES.remove().ligne.close();
          surveille = !LIBRES.isEmpty();
          if (!surveille) return;
        }
      }
    }
  }

  /** Null si ce son ne peut pas être lu. */
  static Contenu lire(String source) {
    return LUS.computeIfAbsent(source, s -> {
      if (s.startsWith(MICRO)) return null;
      try (InputStream entree = s.startsWith(Images.FICHIER) ? new java.io.FileInputStream(s.substring(Images.FICHIER.length())) : Sons.class.getResourceAsStream("/" + s)) {
        if (entree == null) return null;
        AudioInputStream son = AudioSystem.getAudioInputStream(new BufferedInputStream(entree));
        AudioFormat f = son.getFormat();
        // Un fichier posé à côté du .jar peut être écrit autrement : on le ramène au genre que tous les ordinateurs connaissent.
        AudioFormat simple = new AudioFormat(f.getSampleRate(), 16, f.getChannels(), true, false);
        if (!f.matches(simple)) son = AudioSystem.getAudioInputStream(simple, son);
        byte[] octets = son.readAllBytes();
        return octets.length < simple.getFrameSize() ? null : new Contenu(simple, octets);
      } catch (IOException | UnsupportedAudioFileException | IllegalArgumentException e) {
        return null;
      }
    });
  }

  // ----- Enregistrer -----

  /** Le micro, écouté dans son propre fil. */
  private static class Ecouteur extends Thread {
    private final TargetDataLine ligne;
    private final ByteArrayOutputStream entendu = new ByteArrayOutputStream();
    private final Runnable perdu;
    private volatile boolean ouvert = true;

    Ecouteur(Runnable perdu) throws LineUnavailableException {
      super("micro");
      this.perdu = perdu;
      setDaemon(true);
      ligne = ESSAI ? null : AudioSystem.getTargetDataLine(VOIX);
      if (ligne != null) {
        ligne.open(VOIX);
        ligne.start();
      }
    }

    @Override
    public void run() {
      byte[] morceau = new byte[4410];
      while (ouvert && entendu.size() < MICRO_MAX) {
        int n = ligne != null ? ligne.read(morceau, 0, morceau.length) : note(morceau);
        if (n <= 0) break;
        entendu.write(morceau, 0, n);
      }
      if (ligne != null) ligne.close();
      if (ouvert && entendu.size() < MICRO_MAX) perdu.run();
    }

    private int note(byte[] morceau) {
      for (int n = 0; n < morceau.length; n += 2) {
        int v = (int) (8000 * Math.sin((entendu.size() + n) / 32.0));
        morceau[n] = (byte) v;
        morceau[n + 1] = (byte) (v >> 8);
      }
      try {
        Thread.sleep(50);
      } catch (InterruptedException e) {
        return 0;
      }
      return morceau.length;
    }

    byte[] finir() {
      ouvert = false;
      if (ligne != null) ligne.stop();
      try {
        join(1000);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
      }
      return entendu.toByteArray();
    }
  }

  /** `suite` reçoit null quand le micro est prêt, sinon ce qui ne va pas. */
  void ouvrirMicro(Consumer<String> suite) {
    fil.execute(() -> {
      fermer();
      String probleme = null;
      try {
        micro = new Ecouteur(perdu);
        micro.start();
        signe.accept(true);
      } catch (LineUnavailableException | IllegalArgumentException | SecurityException e) {
        probleme = "Ce programme ne trouve pas de micro qui marche. Branche un micro, puis réessaie.";
      }
      suite.accept(probleme);
    });
  }

  /** `suite` reçoit la source du son et sa durée. La source est null s'il n'y a rien. */
  void finirMicro(BiConsumer<String, Integer> suite) {
    fil.execute(() -> {
      byte[] octets = fermer();
      if (octets.length < 2) {
        suite.accept(null, 0);
        return;
      }
      String source = MICRO + ++numeroVoix;
      Contenu voix = new Contenu(VOIX, octets);
      LUS.put(source, voix);
      suite.accept(source, voix.duree());
    });
  }

  void fermerMicro() {
    fil.execute(this::fermer);
  }

  private byte[] fermer() {
    if (micro == null) return new byte[0];
    byte[] octets = micro.finir();
    micro = null;
    signe.accept(false);
    return octets;
  }

  // ----- Fichiers -----

  static String sourceDe(String nom) {
    return Images.FICHIER + Images.fichier(nom).getPath();
  }

  static void oublier(String source) {
    LUS.remove(source);
  }

  /** En millièmes de seconde. 0 si ce son ne peut pas être lu. */
  int duree(String source) {
    Contenu contenu = lire(source);
    return contenu == null ? 0 : contenu.duree();
  }

  /** Écrit une partie d'un son à côté du .jar. */
  void enregistrer(String nom, String source, double debut, double fin) throws IOException {
    Contenu contenu = lire(source);
    if (contenu == null) throw new IOException("son perdu");
    int depart = contenu.place(debut);
    int longueur = Math.max(contenu.format.getFrameSize(), contenu.place(fin) - depart);
    AudioInputStream partie = new AudioInputStream(new ByteArrayInputStream(contenu.octets, depart, longueur), contenu.format, longueur / contenu.format.getFrameSize());
    Images.deposer(nom, fichier -> AudioSystem.write(partie, AudioFileFormat.Type.WAVE, fichier));
    oublier(sourceDe(nom));
  }
}
