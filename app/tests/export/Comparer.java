import java.nio.file.Files;
import java.nio.file.Path;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.ScriptableObject;

/** Fait passer des programmes dans le moteur du .jar. Arguments : passer.js, la liste des programmes, le fichier de résultat. */
public class Comparer {
  public static void main(String[] a) throws Exception {
    Thread fil = new Thread(null, () -> {
      try (Context c = Context.enter(); var moteur = Comparer.class.getResourceAsStream("/moteur.js")) {
        c.setLanguageVersion(Context.VERSION_ES6);
        ScriptableObject s = c.initStandardObjects();
        c.evaluateString(s, "var globalThis = this, console = { error: function () {} };", "depart", 1, null);
        c.evaluateString(s, new String(moteur.readAllBytes(), "UTF-8"), "moteur.js", 1, null);
        c.evaluateString(s, Files.readString(Path.of(a[0])), "passer.js", 1, null);
        c.evaluateString(s, "var programmes = " + Files.readString(Path.of(a[1])), "programmes", 1, null);
        Files.writeString(Path.of(a[2]), Context.toString(c.evaluateString(s, "passer(creerMoteur, programmes).join('\\n')", "passer", 1, null)));
      } catch (Exception e) {
        e.printStackTrace();
        System.exit(1);
      }
    }, "comparer", 256L << 20);
    fil.start();
    fil.join();
  }
}
