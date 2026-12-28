package tangara;

import java.awt.BorderLayout;
import java.awt.Dimension;
import java.awt.EventQueue;
import java.awt.FileDialog;
import java.awt.GraphicsEnvironment;
import java.awt.Rectangle;
import java.awt.Taskbar;
import java.io.File;
import java.io.IOException;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import javax.imageio.ImageIO;
import javax.swing.BorderFactory;
import javax.swing.JDialog;
import javax.swing.JFrame;
import javax.swing.JOptionPane;
import javax.swing.JScrollPane;
import javax.swing.JTextArea;
import javax.swing.Timer;
import javax.swing.WindowConstants;

/** La fenêtre du programme de l'élève : son écran, et ses messages s'il en écrit. */
public class Fenetre extends JFrame {
  private static final int MESSAGES_MAX = 500;
  /** Le programme place son Cadre en plusieurs commandes : on attend qu'il ait fini avant de changer la fenêtre. */
  static final int ATTENTE_CADRE_MS = 200;
  private final Ecran ecran = new Ecran(0);
  private final JTextArea texte = new JTextArea(5, 20);
  private final JScrollPane bas = new JScrollPane(texte);
  private final Deque<String> messages = new ArrayDeque<>();
  /** Les fenêtres ouvertes par le programme, avec leur numéro. */
  private final Map<Integer, Volet> volets = new HashMap<>();
  private int devant;
  private String dernier;
  private int fois;
  private boolean erreurMontree;
  private int dernierDialogue;
  private double echelle;
  private Dimension taille;
  private final Timer cadrage = new Timer(ATTENTE_CADRE_MS, e -> cadrer());

  public static void ouvrir() {
    EventQueue.invokeLater(() -> {
      try {
        new Fenetre().demarrer();
      } catch (Exception e) {
        JOptionPane.showMessageDialog(null, "Ce fichier est abîmé. Exporte à nouveau le programme depuis Tangara.", "Tangara", JOptionPane.ERROR_MESSAGE);
      }
    });
  }

  private void demarrer() throws IOException {
    setTitle(Moteur.lire("titre.txt"));
    // Fermer arrête tout, même une boucle sans fin : le programme tourne dans un autre fil.
    setDefaultCloseOperation(WindowConstants.EXIT_ON_CLOSE);
    var icone = ImageIO.read(Fenetre.class.getResource("/icone.png"));
    setIconImage(icone);
    if (Taskbar.isTaskbarSupported() && Taskbar.getTaskbar().isSupported(Taskbar.Feature.ICON_IMAGE)) Taskbar.getTaskbar().setIconImage(icone);

    Rectangle place = GraphicsEnvironment.getLocalGraphicsEnvironment().getMaximumWindowBounds();
    echelle = Math.min(1.5, Math.min(place.width * 0.85 / Ecran.LARGEUR, (place.height * 0.85 - 60) / Ecran.HAUTEUR));
    texte.setEditable(false);
    texte.setLineWrap(true);
    texte.setWrapStyleWord(true);
    texte.setMargin(new java.awt.Insets(8, 12, 8, 12));
    texte.setFont(texte.getFont().deriveFont(15f));
    bas.setBorder(BorderFactory.createEmptyBorder());
    bas.setVisible(false);
    add(ecran, BorderLayout.CENTER);
    add(bas, BorderLayout.SOUTH);
    setMinimumSize(new Dimension(200, 150));
    cadrage.setRepeats(false);
    ecran.demarrer(new Moteur(this::montrer, this::montrerFenetres, this::ajouter, this::expliquer, this::setTitle, this::repondre, ecran::montrerMicro, this::choisir));
  }

  private void montrer(List<Dessin> dessins) {
    ecran.montrer(dessins);
    if (!voulue().equals(taille)) cadrage.start();
  }

  /** La dernière est devant. */
  private void montrerFenetres(List<Moteur.Ouverte> ouvertes) {
    Set<Integer> fermees = new HashSet<>(volets.keySet());
    for (Moteur.Ouverte o : ouvertes) {
      fermees.remove(o.id);
      volets.computeIfAbsent(o.id, id -> new Volet(this, id, volets.size(), echelle, ecran.moteur())).montrer(o.titre, o.dessins);
    }
    for (int id : fermees) volets.remove(id).fermer();
    int dernier = ouvertes.isEmpty() ? 0 : ouvertes.get(ouvertes.size() - 1).id;
    if (dernier != devant && dernier != 0 && volets.get(dernier).isVisible() && !volets.get(dernier).isActive()) volets.get(dernier).toFront();
    devant = dernier;
  }

  private Dimension voulue() {
    return new Dimension((int) Math.round(ecran.partie().getWidth() * echelle), (int) Math.round(ecran.partie().getHeight() * echelle));
  }

  /** Donne à la fenêtre la taille du Cadre, ou de tout l'écran s'il n'y en a pas. La première fois, l'ouvre. */
  private void cadrer() {
    if (voulue().equals(taille)) return;
    taille = voulue();
    if (isVisible() && (getExtendedState() & MAXIMIZED_BOTH) != 0) return;
    ecran.setPreferredSize(taille);
    pack();
    setLocationRelativeTo(null);
    if (!isVisible()) setVisible(true);
  }

  private void ajouter(String message) {
    // Comme dans la console de Tangara, un message répété ne prend qu'une ligne.
    fois = message.equals(dernier) ? fois + 1 : 1;
    dernier = message;
    if (fois > 1) messages.removeLast();
    messages.add(fois > 1 ? message + "  (" + fois + " fois)" : message);
    if (messages.size() > MESSAGES_MAX) messages.remove();
    texte.setText(String.join("\n", messages));
    texte.setCaretPosition(texte.getDocument().getLength());
    if (bas.isVisible()) return;
    bas.setVisible(true);
    // La fenêtre s'agrandit pour les messages : l'écran garde sa taille.
    if (isVisible() && (getExtendedState() & MAXIMIZED_BOTH) == 0) setSize(getWidth(), getHeight() + bas.getPreferredSize().height);
    validate();
  }

  /** La fenêtre de l'ordinateur, pour un BoutonFichier. Null si l'élève a annulé. */
  private File choisir(boolean enregistrer) {
    // Pour les essais, qui ne peuvent pas cliquer dans cette fenêtre.
    String essai = System.getProperty("tangara.fichier");
    if (essai != null) return new File(essai);
    FileDialog fenetre = new FileDialog(this, enregistrer ? "Choisir où enregistrer" : "Choisir un fichier", enregistrer ? FileDialog.SAVE : FileDialog.LOAD);
    fenetre.setDirectory(Images.dossier().getPath());
    fenetre.setVisible(true);
    return fenetre.getFile() == null ? null : new File(fenetre.getDirectory(), fenetre.getFile());
  }

  private void repondre(Moteur.Dialogue d) {
    if (d.id == dernierDialogue) return;
    dernierDialogue = d.id;
    cadrer();
    Volet volet = volets.get(d.fenetre);
    if (volet != null) volet.cadrer();
    ecran.moteur().repondre(d.id, Boite.demander(volet == null ? this : volet, d.texte, d.boutons));
  }

  /** Une seule boîte : une erreur dans une boucle ne doit pas en ouvrir cent. Elle n'arrête rien : les messages suivants arrivent, et le programme peut continuer. */
  private void expliquer(String erreur) {
    ajouter(erreur);
    if (erreurMontree) return;
    erreurMontree = true;
    cadrer();
    JDialog boite = new JOptionPane(erreur, JOptionPane.WARNING_MESSAGE).createDialog(this, "Il y a une erreur dans le programme");
    boite.setModal(false);
    boite.setVisible(true);
  }
}
