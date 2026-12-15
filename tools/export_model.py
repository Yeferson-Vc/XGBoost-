# Converts xgboost.pkl into a compact JSON that the Bun server evaluates (no Python at runtime).
import json, sys
from ubj import booster_from_pkl
m = booster_from_pkl(sys.argv[1])
L = m['Model']['learner']
trees = []
for t in L['gradient_booster']['model']['trees']:
    trees.append([t['left_children'], t['right_children'], t['split_indices'], t['split_conditions'], t['default_left']])
out = {'features': L['feature_names'], 'base_score': float(L['learner_model_param']['base_score'].strip('[]')),
       'objective': L['objective']['name'], 'trees': trees}
json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
# Also write an official XGBoost JSON copy to validate against the real library
json.dump({'learner': L, 'version': m['Model'].get('version', [3, 4, 1])}, open(sys.argv[3], 'w'))
print('arboles', len(trees), 'base', out['base_score'])
