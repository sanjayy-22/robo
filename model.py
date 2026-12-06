from roboflow import Roboflow

rf = Roboflow(api_key="d5oPu9yzIlN4HgpODhSw")
model = rf.workspace().project("asl-dataset-p9yw8-6kr2e").version(1).models()[0]
model.download()  # saves weights.pt in your current folder