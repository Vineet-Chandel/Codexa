import os
import re

TARGET_DIR = "/Users/vineetchandel/Developer/CodeSarthi-main"
EXCLUDE_DIRS = {".git", "node_modules", ".next", "dist", "build", "coverage", "cache"}

def replacer(match):
    text = match.group(0)
    # Check exact matches first
    if text == "CodeSarthi": return "Codexa"
    if text == "codesarthi": return "codexa"
    if text == "CODESARTHI": return "CODEXA"
    if text == "Code Sarthi": return "Codexa"
    if text == "CODE SARTHI": return "CODEXA"
    if text == "code-sarthi": return "codexa"
    if text == "code_sarthi": return "codexa"
    if text == "Code-Sarthi": return "Codexa"
    if text == "Code_Sarthi": return "Codexa"
    if text == "CODE-SARTHI": return "CODEXA"
    if text == "CODE_SARTHI": return "CODEXA"
    
    # Fallbacks based on casing
    if text.islower():
        if '-' in text: return "codexa"
        if '_' in text: return "codexa"
        if '.' in text: return "codexa"
        return "codexa"
    if text.isupper():
        return "CODEXA"
    
    # Capitalized / Title case
    if text[0].isupper():
        return "Codexa"
        
    return "Codexa"

pattern = re.compile(r"code[-_.\s]?sarthi", re.IGNORECASE)

def rename_files_and_dirs(directory):
    renamed = []
    # Rename directories bottom-up
    for root, dirs, files in os.walk(directory, topdown=False):
        for name in dirs:
            if name in EXCLUDE_DIRS:
                continue
            if pattern.search(name):
                new_name = pattern.sub(replacer, name)
                old_path = os.path.join(root, name)
                new_path = os.path.join(root, new_name)
                os.rename(old_path, new_path)
                renamed.append(f"{old_path} -> {new_path}")
                
        for name in files:
            if pattern.search(name):
                new_name = pattern.sub(replacer, name)
                old_path = os.path.join(root, name)
                new_path = os.path.join(root, new_name)
                os.rename(old_path, new_path)
                renamed.append(f"{old_path} -> {new_path}")
    return renamed

def process_file_contents(directory):
    modified = []
    occurrences = 0
    for root, dirs, files in os.walk(directory):
        dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
        
        for name in files:
            # Skip python scripts used for migration to avoid self-modification issues during run
            if name in ["audit.py", "migrate.py", "audit_report.json"]:
                continue
                
            filepath = os.path.join(root, name)
            try:
                with open(filepath, 'r', encoding='utf-8') as f:
                    content = f.read()
            except Exception:
                continue
            
            matches = pattern.findall(content)
            if matches:
                new_content = pattern.sub(replacer, content)
                with open(filepath, 'w', encoding='utf-8') as f:
                    f.write(new_content)
                modified.append(filepath)
                occurrences += len(matches)
                
    return modified, occurrences

if __name__ == "__main__":
    print("Renaming files and directories...")
    renames = rename_files_and_dirs(TARGET_DIR)
    for r in renames:
        print(r)
        
    print("Processing file contents...")
    modified, occurrences = process_file_contents(TARGET_DIR)
    
    print(f"Migration complete.")
    print(f"Renamed {len(renames)} files/directories.")
    print(f"Modified {len(modified)} files ({occurrences} replacements).")
